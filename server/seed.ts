import fs from 'node:fs';
import path from 'node:path';
import { createNotification, db, ensureSellerWallet, initSchema, logAudit, setSetting } from './db.ts';
import {
  PRIVATE_STORAGE_DIR,
  SAMPLES_STORAGE_DIR,
  createId,
  formatFileSize,
  hashPassword,
  sha256File,
} from './security.ts';

function writeStudyDocument(targetDir: string, filename: string, title: string, bodyLines: string[]): { size: number; sha256: string } {
  const fullPath = path.resolve(targetDir, filename);
  const content = [
    '============================================================',
    '  MyPrivateTutor.com — Verified Digital Study Material',
    `  Title: ${title}`,
    '============================================================',
    '',
    ...bodyLines,
    '',
    '------------------------------------------------------------',
    'Prepared exclusively for licensed learners on MyPrivateTutor.com',
    'Redistribution without author permission is prohibited.',
    '',
  ].join('\n');
  fs.writeFileSync(fullPath, content, 'utf-8');
  const stats = fs.statSync(fullPath);
  return { size: stats.size, sha256: sha256File(fullPath) };
}

export function seedDatabaseIfEmpty(): void {
  initSchema();

  const existing = db.prepare('SELECT COUNT(*) as count FROM users').get() as { count: number };
  if (existing.count > 0) {
    return;
  }

  const now = new Date().toISOString();
  const futureDate = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString();

  // Platform settings
  setSetting('global_commission_percent', '10');
  setSetting('min_payout_amount', '500');
  setSetting('max_download_limit', '10');
  setSetting('currency_symbol', 'Rs');
  setSetting('platform_name', 'MyPrivateTutor.com');
  setSetting('payout_schedule', 'Weekly (Every Friday)');

  // Demo users (passwords are scrypt-hashed)
  const adminId = 'usr_admin_01';
  const sellerArjunId = 'usr_seller_arjun';
  const sellerMeeraId = 'usr_seller_meera';
  const sellerRohanId = 'usr_seller_rohan';
  const buyerId = 'usr_buyer_ananya';

  const insertUser = db.prepare(`
    INSERT INTO users (id, email, password_hash, full_name, phone, bio, status, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 'active', ?)
  `);
  const insertRole = db.prepare(`INSERT INTO user_roles (user_id, role, created_at) VALUES (?, ?, ?)`);

  insertUser.run(adminId, 'admin@myprivatetutor.com', hashPassword('Admin@12345'), 'Vikram Nair', '+91 98200 11001', 'Marketplace Operations & Content Moderation Lead', now);
  insertRole.run(adminId, 'admin', now);
  insertRole.run(adminId, 'buyer', now);

  insertUser.run(sellerArjunId, 'dr.arjun@myprivatetutor.com', hashPassword('Seller@12345'), 'Dr. Arjun Verma', '+91 98111 22401', 'IIT Delhi alumnus with 12 years of JEE Advanced mathematics coaching experience.', now);
  insertRole.run(sellerArjunId, 'buyer', now);
  insertRole.run(sellerArjunId, 'seller', now);

  insertUser.run(sellerMeeraId, 'prof.meera@myprivatetutor.com', hashPassword('Seller@12345'), 'Prof. Meera Iyer', '+91 98450 33108', 'Senior physics & biology educator specializing in visual handwritten revision notes.', now);
  insertRole.run(sellerMeeraId, 'buyer', now);
  insertRole.run(sellerMeeraId, 'seller', now);

  insertUser.run(sellerRohanId, 'rohan.cs@myprivatetutor.com', hashPassword('Seller@12345'), 'Rohan Deshmukh', '+91 97654 44902', 'Systems engineer and university lecturer creating structured CS & engineering decks.', now);
  insertRole.run(sellerRohanId, 'buyer', now);
  insertRole.run(sellerRohanId, 'seller', now);

  insertUser.run(buyerId, 'student@myprivatetutor.com', hashPassword('Buyer@12345'), 'Ananya Sharma', '+91 99100 55209', 'Preparing for JEE Advanced and first-year engineering coursework.', now);
  insertRole.run(buyerId, 'buyer', now);

  // Seller profiles
  const insertSeller = db.prepare(`
    INSERT INTO seller_profiles (user_id, display_name, headline, bio, expertise, subjects, education_level, contact_email, status, verified, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', 1, ?)
  `);
  insertSeller.run(
    sellerArjunId,
    'Dr. Arjun Verma',
    'IIT JEE Mathematics Specialist · 12 yrs',
    'Author of concise problem-solving compendiums for Calculus, Algebra, and Coordinate Geometry. Over 4,200 students mentored.',
    'JEE Advanced, Calculus, Linear Algebra',
    'Mathematics, Competitive Exams',
    'Competitive Examination',
    'dr.arjun@myprivatetutor.com',
    now
  );
  insertSeller.run(
    sellerMeeraId,
    'Prof. Meera Iyer',
    'Physics & Medical Prep Educator',
    'Known for crystal-clear diagram-first handwritten study packs tailored for NEET, CBSE Boards, and undergraduate physics.',
    'Mechanics, Electromagnetism, Cell Biology',
    'Physics, Biology, Medical',
    'High School & Medical',
    'prof.meera@myprivatetutor.com',
    now
  );
  insertSeller.run(
    sellerRohanId,
    'Rohan Deshmukh',
    'Computer Science & Engineering Lecturer',
    'Practical algorithms, data structures, DBMS, and software engineering lecture decks used by university students nationwide.',
    'DSA, Operating Systems, Accounting Automation',
    'Computer Science, Engineering',
    'Undergraduate',
    'rohan.cs@myprivatetutor.com',
    now
  );

  ensureSellerWallet(sellerArjunId);
  ensureSellerWallet(sellerMeeraId);
  ensureSellerWallet(sellerRohanId);

  // Categories
  const categories = [
    ['cat_competitive', 'Competitive Exams', 'competitive-exams', 'JEE, NEET, GATE, CAT, and national entrance prep'],
    ['cat_science', 'Pure Sciences', 'pure-sciences', 'Physics, Chemistry, Biology, and Mathematics foundations'],
    ['cat_engineering', 'Engineering & CS', 'engineering-cs', 'Computer science, algorithms, electronics, and core engineering'],
    ['cat_commerce', 'Commerce & Finance', 'commerce-finance', 'Accounting, Business Studies, Economics, and CFA/CA notes'],
    ['cat_medical', 'Medical & Life Sciences', 'medical-life-sciences', 'Anatomy, physiology, pharmacology, and NEET Biology'],
    ['cat_humanities', 'Languages & Humanities', 'languages-humanities', 'English literature, academic writing, and essay guides'],
  ];
  const insertCat = db.prepare(`INSERT INTO categories (id, name, slug, description, created_at) VALUES (?, ?, ?, ?, ?)`);
  for (const c of categories) insertCat.run(c[0], c[1], c[2], c[3], now);

  // Subjects
  const subjects = [
    ['sub_math', 'Mathematics', 'mathematics', 'cat_science'],
    ['sub_physics', 'Physics', 'physics', 'cat_science'],
    ['sub_chemistry', 'Chemistry', 'chemistry', 'cat_science'],
    ['sub_biology', 'Biology', 'biology', 'cat_medical'],
    ['sub_cs', 'Computer Science', 'computer-science', 'cat_engineering'],
    ['sub_english', 'English', 'english', 'cat_humanities'],
    ['sub_accounting', 'Accounting', 'accounting', 'cat_commerce'],
    ['sub_business', 'Business Studies', 'business-studies', 'cat_commerce'],
    ['sub_engineering', 'Engineering', 'engineering', 'cat_engineering'],
    ['sub_medical', 'Medical', 'medical', 'cat_medical'],
    ['sub_competitive', 'Competitive Examinations', 'competitive-examinations', 'cat_competitive'],
  ];
  const insertSub = db.prepare(`INSERT INTO subjects (id, name, slug, category_id, created_at) VALUES (?, ?, ?, ?, ?)`);
  for (const s of subjects) insertSub.run(s[0], s[1], s[2], s[3], now);

  // Education levels
  const levels = [
    ['lvl_hs', 'High School / Class 11–12', 'high-school', 1],
    ['lvl_comp', 'Competitive Examination', 'competitive-exam', 2],
    ['lvl_ug', 'Undergraduate / University', 'undergraduate', 3],
    ['lvl_pg', 'Postgraduate / Research', 'postgraduate', 4],
    ['lvl_prof', 'Professional Certification', 'professional', 5],
  ];
  const insertLvl = db.prepare(`INSERT INTO education_levels (id, name, slug, sort_order) VALUES (?, ?, ?, ?)`);
  for (const l of levels) insertLvl.run(l[0], l[1], l[2], l[3]);

  // Seed Products (with generated image paths + real downloadable study files)
  const productSpecs = [
    {
      id: 'prod_jee_math',
      sellerId: sellerArjunId,
      title: 'IIT JEE Mathematics Complete Notes',
      shortDesc: 'High-yield Calculus, Coordinate Geometry, Algebra, and Vectors handwritten pack with solved problems.',
      desc: 'Designed over 8 coaching cycles at top engineering prep centers, this 184-page digital edition condenses every formula, shortcut theorem, and trap pattern tested in JEE Main & Advanced. Includes annotated graphs, 320+ graded practice problems, and quick-revision chapter mind maps. Buy this pack today and automatically receive Solutions for 5 Years Questions FREE via our BOGO offer.',
      catId: 'cat_competitive',
      subId: 'sub_math',
      lvlId: 'lvl_comp',
      classGrade: 'Class 11–12',
      university: 'IIT Prep',
      exam: 'JEE Main & Advanced',
      board: 'CBSE / State Boards',
      course: 'Complete Mathematics',
      topic: 'Calculus, Coordinate Geometry & Algebra',
      materialType: 'Handwritten Notes',
      format: 'PDF',
      pages: 184,
      regPrice: 2999,
      discPrice: 2500,
      cover: '/src/assets/images/product_jee_math_1797070471009.jpg',
      status: 'published',
      featured: 1,
      trending: 1,
      sales: 148,
      rating: 4.9,
      ratingCount: 38,
      fileContent: [
        'Chapter 1: Limits, Continuity & Differentiability',
        '  - Standard Limit Expansions (sin x, tan x, e^x, ln(1+x))',
        '  - L\'Hopital Rule Conditions & Common Traps',
        'Chapter 2: Integral Calculus & Area Under Curves',
        '  - King & Queen Properties of Definite Integrals',
        '  - Reduction Formulae Table',
        'Chapter 3: Coordinate Geometry & Conic Sections',
        '  - Tangents, Normals & Director Circle Equations',
        'Chapter 4: Vectors, 3D Geometry & Matrices',
        '  - Shortest Distance Between Skew Lines',
        '  - Cayley-Hamilton Theorem Applications',
      ],
    },
    {
      id: 'prod_jee_5yr_solutions',
      sellerId: sellerArjunId,
      title: 'Solutions for 5 Years JEE Math Questions',
      shortDesc: 'Step-by-step worked solutions for the past 5 years of JEE Main & Advanced Mathematics papers.',
      desc: 'A companion archive covering every official shift from the last 5 examination years. Each question features alternative speed-solving methods, difficulty ratings, and error-avoidance notes. Available standalone or FREE when bundled with IIT JEE Mathematics Complete Notes.',
      catId: 'cat_competitive',
      subId: 'sub_competitive',
      lvlId: 'lvl_comp',
      classGrade: 'Class 12 / Dropper',
      university: 'IIT Prep',
      exam: 'JEE Main & Advanced',
      board: 'NTA',
      course: 'Past Paper Solutions',
      topic: '2021–2025 Solved Archive',
      materialType: 'Solved Papers',
      format: 'PDF',
      pages: 142,
      regPrice: 950,
      discPrice: 750,
      cover: '/src/assets/images/product_jee_math_1797070471009.jpg',
      status: 'published',
      featured: 0,
      trending: 1,
      sales: 112,
      rating: 4.8,
      ratingCount: 24,
      fileContent: [
        '2025 JEE Advanced Paper 1 — Question 1 to 18 Detailed Solutions',
        '2024 JEE Main & Advanced — Calculus & Algebra Speed Tricks',
        '2023 Complete Archive — Coordinate Geometry Shortcuts',
        '2022–2021 Archive — Probability, Complex Numbers & Differential Equations',
      ],
    },
    {
      id: 'prod_physics_mechanics',
      sellerId: sellerMeeraId,
      title: 'Mechanics & Wave Optics Visual Study Pack',
      shortDesc: 'Clean free-body diagrams, wave mechanics curves, and board-to-JEE derivation sheets.',
      desc: 'Built for students who learn visually, this pack pairs crisp vector diagrams with concise derivation steps across Kinematics, Rotational Dynamics, SHM, and Wave Optics. Includes printable formula flashcards and 150 conceptual checkpoints.',
      catId: 'cat_science',
      subId: 'sub_physics',
      lvlId: 'lvl_hs',
      classGrade: 'Class 11–12',
      university: '',
      exam: 'JEE / NEET / CBSE',
      board: 'CBSE / ICSE',
      course: 'Core Physics',
      topic: 'Mechanics, Waves & Optics',
      materialType: 'Study Guide',
      format: 'PDF',
      pages: 116,
      regPrice: 1200,
      discPrice: 899,
      cover: '/src/assets/images/product_physics_notes_1797070469124.jpg',
      status: 'published',
      featured: 1,
      trending: 1,
      sales: 94,
      rating: 4.9,
      ratingCount: 19,
      fileContent: [
        'Module 1: Projectile Motion & Relative Velocity Vectors',
        'Module 2: Work-Energy Theorem & Center of Mass Collisions',
        'Module 3: Rotational Inertia & Rolling Without Slipping',
        'Module 4: Standing Waves, Beats & Doppler Effect',
        'Module 5: Young\'s Double Slit & Diffraction Patterns',
      ],
    },
    {
      id: 'prod_cs_algorithms',
      sellerId: sellerRohanId,
      title: 'Data Structures & Algorithms Workbook',
      shortDesc: 'Interview-ready tree, graph, DP, and complexity analysis sheets with clean pseudocode.',
      desc: 'A structured semester workbook crafted for Computer Science undergraduates and technical interview candidates. Covers asymptotic notation, heaps, balanced BSTs, Dijkstra/Bellman-Ford, dynamic programming patterns, and 45 annotated complexity tables.',
      catId: 'cat_engineering',
      subId: 'sub_cs',
      lvlId: 'lvl_ug',
      classGrade: 'Year 2–4',
      university: 'All Engineering Universities',
      exam: 'GATE CS / Placements',
      board: 'University',
      course: 'B.Tech CSE / MCA',
      topic: 'Trees, Graphs & Dynamic Programming',
      materialType: 'Workbook',
      format: 'PPTX',
      pages: 96,
      regPrice: 1499,
      discPrice: 1150,
      cover: '/src/assets/images/product_cs_guide_1797070470928.jpg',
      status: 'published',
      featured: 1,
      trending: 1,
      sales: 129,
      rating: 4.8,
      ratingCount: 31,
      fileContent: [
        'Unit 1: Time & Space Complexity (Master Theorem & Recurrences)',
        'Unit 2: Binary Trees, AVL Rotations & Trie Indexing',
        'Unit 3: Graph Traversals (BFS, DFS, Topological Sort, MST)',
        'Unit 4: Dynamic Programming State Transition Templates',
        'Unit 5: Greedy Proofs & Amortized Analysis',
      ],
    },
    {
      id: 'prod_biology_anatomy',
      sellerId: sellerMeeraId,
      title: 'Cell Biology & Plant Anatomy Illustrated Notes',
      shortDesc: 'High-resolution botanical and cellular diagrams paired with NCERT line-by-line highlights.',
      desc: 'Specifically tailored for NEET aspirants and undergraduate botany students. Features clearly labeled organellar cross-sections, monocot vs dicot comparative tables, and memory mnemonics for rapid pre-exam recall.',
      catId: 'cat_medical',
      subId: 'sub_biology',
      lvlId: 'lvl_comp',
      classGrade: 'Class 11–12',
      university: 'Medical Entrance',
      exam: 'NEET UG',
      board: 'NCERT',
      course: 'Botany & Cell Science',
      topic: 'Plant Anatomy & Cellular Morphology',
      materialType: 'Illustrated Notes',
      format: 'PDF',
      pages: 88,
      regPrice: 850,
      discPrice: 649,
      cover: '/src/assets/images/product_biology_notes_1797070470436.jpg',
      status: 'published',
      featured: 0,
      trending: 1,
      sales: 86,
      rating: 4.9,
      ratingCount: 16,
      fileContent: [
        'Chapter 1: Eukaryotic Cell Ultrastructure & Organelles',
        'Chapter 2: Mitosis, Meiosis & Cell Cycle Checkpoints',
        'Chapter 3: Dicot vs Monocot Stem & Root Vascular Bundles',
        'Chapter 4: Plant Growth Regulators & Photosynthesis Pathways',
      ],
    },
    {
      id: 'prod_accounting_excel',
      sellerId: sellerRohanId,
      title: 'Financial Accounting & Ratio Models Pack',
      shortDesc: 'Editable Excel templates for balance sheets, cash flow statements, and ratio dashboards.',
      desc: 'Designed for B.Com, MBA, and CA Foundation learners. Includes automated trial balance templates, depreciation schedules (SLM & WDV), DCF valuation basics, and worked case studies with explanatory DOCX guidebooks.',
      catId: 'cat_commerce',
      subId: 'sub_accounting',
      lvlId: 'lvl_ug',
      classGrade: 'Undergraduate',
      university: 'Commerce & Business',
      exam: 'CA Foundation / MBA',
      board: 'University',
      course: 'Financial Accounting',
      topic: 'Statements, Cash Flow & Ratios',
      materialType: 'Spreadsheet Pack',
      format: 'XLSX',
      pages: 42,
      regPrice: 999,
      discPrice: 799,
      cover: '/src/assets/images/product_cs_guide_1797070470928.jpg',
      status: 'published',
      featured: 0,
      trending: 0,
      sales: 63,
      rating: 4.7,
      ratingCount: 12,
      fileContent: [
        'Sheet 1: Trial Balance to P&L Automated Linkages',
        'Sheet 2: Cash Flow Indirect Method Reconciliation',
        'Sheet 3: Liquidity, Solvency & Profitability Ratios',
        'Sheet 4: Worked Depreciation Schedule (SLM / WDV)',
      ],
    },
    {
      id: 'prod_chem_organic',
      sellerId: sellerArjunId,
      title: 'Organic Chemistry Reaction Mechanisms Map',
      shortDesc: 'Single-reference mechanism flowcharts covering SN1/SN2, named reactions, and stereochemistry.',
      desc: 'Stop memorizing disconnected equations. This compact ZIP bundle includes printable reaction flowcharts, reagent cheat sheets, and stereochemistry practice drills tailored for JEE and NEET revision weeks.',
      catId: 'cat_science',
      subId: 'sub_chemistry',
      lvlId: 'lvl_hs',
      classGrade: 'Class 12',
      university: '',
      exam: 'JEE / NEET / Boards',
      board: 'CBSE / ISC',
      course: 'Organic Chemistry',
      topic: 'Mechanisms & Named Reactions',
      materialType: 'Formula Sheets',
      format: 'ZIP',
      pages: 64,
      regPrice: 699,
      discPrice: 499,
      cover: '/src/assets/images/product_physics_notes_1797070469124.jpg',
      status: 'published',
      featured: 0,
      trending: 0,
      sales: 77,
      rating: 4.6,
      ratingCount: 15,
      fileContent: [
        'Flowchart A: Alkanes, Alkenes & Alkynes Conversions',
        'Flowchart B: Nucleophilic Substitution (SN1 vs SN2 vs E1 vs E2)',
        'Flowchart C: Aldol, Cannizzaro, Reimer-Tiemann & Named Reactions',
      ],
    },
    {
      id: 'prod_english_essay',
      sellerId: sellerMeeraId,
      title: 'Academic Essay & Research Writing Blueprint',
      shortDesc: 'Structured DOCX templates, citation checklists, and annotated A-grade sample essays.',
      desc: 'Ideal for senior high school, IELTS, and undergraduate coursework. Covers thesis formulation, paragraph cohesion, APA/MLA referencing, and editing heuristics for clear persuasive prose.',
      catId: 'cat_humanities',
      subId: 'sub_english',
      lvlId: 'lvl_ug',
      classGrade: 'Undergraduate',
      university: 'All Universities',
      exam: 'IELTS / Academic Writing',
      board: 'Global',
      course: 'Composition & Rhetoric',
      topic: 'Essays, Research Papers & Editing',
      materialType: 'Templates',
      format: 'DOCX',
      pages: 52,
      regPrice: 550,
      discPrice: 399,
      cover: '/src/assets/images/product_biology_notes_1797070470436.jpg',
      status: 'published',
      featured: 0,
      trending: 0,
      sales: 51,
      rating: 4.8,
      ratingCount: 9,
      fileContent: [
        'Template 1: Argumentative Essay Outline & Evidence Matrix',
        'Template 2: Literature Review Synthesis Table',
        'Checklist: Academic Tone, Clarity & APA 7th Citations',
      ],
    },
    // Pending moderation item so Admin has live queue items immediately
    {
      id: 'prod_pending_os',
      sellerId: sellerRohanId,
      title: 'Operating Systems Scheduling & Deadlocks Deck',
      shortDesc: 'University lecture slides covering CPU scheduling, semaphores, paging, and Banker algorithm.',
      desc: 'Comprehensive 74-slide PPTX deck with step-by-step Gantt chart animations and memory page replacement exercises prepared for B.Tech Semester 4 exams.',
      catId: 'cat_engineering',
      subId: 'sub_engineering',
      lvlId: 'lvl_ug',
      classGrade: 'Year 2',
      university: 'Engineering Universities',
      exam: 'GATE CS / Semester Exams',
      board: 'University',
      course: 'Operating Systems',
      topic: 'Scheduling, Concurrency & Virtual Memory',
      materialType: 'Presentation Deck',
      format: 'PPTX',
      pages: 74,
      regPrice: 799,
      discPrice: 599,
      cover: '/src/assets/images/product_cs_guide_1797070470928.jpg',
      status: 'pending_review',
      featured: 0,
      trending: 0,
      sales: 0,
      rating: 0,
      ratingCount: 0,
      fileContent: [
        'Slide Set 1: Process States & PCB Context Switching',
        'Slide Set 2: FCFS, SJF, Round Robin & Priority Scheduling',
        'Slide Set 3: Deadlock Prevention & Banker Algorithm Walkthrough',
      ],
    },
  ];

  const insertProduct = db.prepare(`
    INSERT INTO products (
      id, seller_id, title, short_description, description, category_id, subject_id, education_level_id,
      class_grade, university, examination, board, course, topic, material_type, file_format, file_size,
      page_count, regular_price, discount_price, cover_image, status, is_featured, is_trending,
      sales_count, rating_avg, rating_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertFile = db.prepare(`
    INSERT INTO product_files (id, product_id, storage_name, original_name, mime_type, size_bytes, sha256, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertSample = db.prepare(`
    INSERT INTO product_samples (id, product_id, storage_name, original_name, mime_type, size_bytes, caption, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of productSpecs) {
    const privateName = `${p.id}_full.txt`;
    const sampleName = `${p.id}_sample.txt`;
    const fullMeta = writeStudyDocument(PRIVATE_STORAGE_DIR, privateName, `${p.title} (Full Edition)`, p.fileContent);
    const sampleMeta = writeStudyDocument(SAMPLES_STORAGE_DIR, sampleName, `${p.title} (Free Sample Excerpt)`, [
      'PREVIEW EXCERPT — First 2 topics shown before purchase:',
      '',
      ...p.fileContent.slice(0, 2),
      '',
      'Purchase the complete study pack to unlock all chapters and worked solutions.',
    ]);

    insertProduct.run(
      p.id,
      p.sellerId,
      p.title,
      p.shortDesc,
      p.desc,
      p.catId,
      p.subId,
      p.lvlId,
      p.classGrade,
      p.university,
      p.exam,
      p.board,
      p.course,
      p.topic,
      p.materialType,
      p.format,
      formatFileSize(fullMeta.size * 1450), // realistic display size for full PDF/deck bundle
      p.pages,
      p.regPrice,
      p.discPrice,
      p.cover,
      p.status,
      p.featured,
      p.trending,
      p.sales,
      p.rating,
      p.ratingCount,
      now,
      now
    );

    insertFile.run(
      createId('fil'),
      p.id,
      privateName,
      `${p.title.replace(/[^a-zA-Z0-9]+/g, '_')}.${p.format.toLowerCase()}.txt`,
      'text/plain',
      fullMeta.size,
      fullMeta.sha256,
      now
    );

    insertSample.run(
      createId('smp'),
      p.id,
      sampleName,
      `${p.title.replace(/[^a-zA-Z0-9]+/g, '_')}_Sample_Preview.txt`,
      'text/plain',
      sampleMeta.size,
      'Sample excerpt & table of contents',
      now
    );
  }

  // BOGO Promotional Offer (explicit example from brief)
  db.prepare(`
    INSERT INTO promotional_offers (
      id, title, description, offer_type, buy_product_id, free_product_id, buy_qty, get_qty, seller_id, status, starts_at, ends_at, created_at
    ) VALUES (?, ?, ?, 'bogo', ?, ?, 1, 1, ?, 'active', ?, ?, ?)
  `).run(
    'off_jee_bogo',
    'JEE Math BOGO Bundle',
    'Buy IIT JEE Mathematics Complete Notes for Rs 2,500 and receive Solutions for 5 Years JEE Math Questions FREE.',
    'prod_jee_math',
    'prod_jee_5yr_solutions',
    sellerArjunId,
    now,
    futureDate,
    now
  );

  // Percentage promo offer
  db.prepare(`
    INSERT INTO promotional_offers (
      id, title, description, offer_type, buy_product_id, buy_qty, get_qty, discount_percent, seller_id, status, starts_at, ends_at, created_at
    ) VALUES (?, ?, ?, 'percentage', ?, 1, 0, 15, ?, 'active', ?, ?, ?)
  `).run(
    'off_cs_15',
    'Extra 15% Off DSA Workbook',
    'Semester prep discount applied automatically at checkout on Data Structures & Algorithms Workbook.',
    'prod_cs_algorithms',
    sellerRohanId,
    now,
    futureDate,
    now
  );

  // Coupons
  const insertCoupon = db.prepare(`
    INSERT INTO coupons (id, code, type, value, min_order_amount, max_uses, used_count, starts_at, ends_at, is_active, created_at)
    VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, 1, ?)
  `);
  insertCoupon.run('cpn_welcome', 'WELCOME10', 'percent', 10, 400, 500, now, futureDate, now);
  insertCoupon.run('cpn_exam20', 'EXAM20', 'percent', 20, 1500, 200, now, futureDate, now);
  insertCoupon.run('cpn_save250', 'SAVE250', 'fixed', 250, 1200, 300, now, futureDate, now);

  // Realistic reviews
  const insertReview = db.prepare(`
    INSERT INTO product_reviews (id, product_id, user_id, rating, title, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertReview.run('rev_1', 'prod_jee_math', buyerId, 5, 'Saved weeks of revision', 'Every calculus property and conic section trick is laid out cleanly. Getting the 5-year solutions included free made this unbeatable value.', now);
  insertReview.run('rev_2', 'prod_physics_mechanics', sellerRohanId, 5, 'Crystal-clear vector diagrams', 'Highly organized free-body diagrams that actually explain why each force acts where it does.', now);
  insertReview.run('rev_3', 'prod_cs_algorithms', sellerArjunId, 5, 'Concise interview reference', 'The DP templates and graph traversal notes are concise enough to review the night before an exam.', now);

  // Seed one completed order for Ananya so her Purchase Library works out of the box too
  const seedOrderId = 'ord_seed_1001';
  db.prepare(`
    INSERT INTO orders (id, buyer_id, order_number, subtotal, discount_total, bogo_discount_total, total_amount, currency, status, payment_provider, payment_status, created_at)
    VALUES (?, ?, 'MPT-2026-1001', 899, 0, 0, 899, 'INR', 'completed', 'mock', 'paid', ?)
  `).run(seedOrderId, buyerId, now);

  db.prepare(`
    INSERT INTO order_items (id, order_id, product_id, seller_id, title, unit_price, discount_amount, final_price, is_free_bogo, commission_rate, commission_amount, seller_earning)
    VALUES ('oi_seed_1', ?, 'prod_physics_mechanics', ?, 'Mechanics & Wave Optics Visual Study Pack', 899, 0, 899, 0, 10, 89.9, 809.1)
  `).run(seedOrderId, sellerMeeraId);

  db.prepare(`
    INSERT INTO payments (id, order_id, provider, provider_ref, amount, currency, status, verified_at, created_at)
    VALUES ('pay_seed_1', ?, 'mock', 'MOCK_TXN_SEED_1001', 899, 'INR', 'verified', ?, ?)
  `).run(seedOrderId, now, now);

  db.prepare(`
    INSERT INTO commissions (id, order_id, order_item_id, seller_id, gross_amount, rate_percent, commission_amount, seller_net_amount, created_at)
    VALUES ('com_seed_1', ?, 'oi_seed_1', ?, 899, 10, 89.9, 809.1, ?)
  `).run(seedOrderId, sellerMeeraId, now);

  // Credit seller wallets with realistic historical earnings
  db.prepare(`UPDATE seller_wallets SET total_earnings = 24809.10, available_balance = 16809.10, pending_payout = 2500.00, total_withdrawn = 5500.00, updated_at = ? WHERE seller_id = ?`).run(now, sellerMeeraId);
  db.prepare(`UPDATE seller_wallets SET total_earnings = 42750.00, available_balance = 18750.00, pending_payout = 0, total_withdrawn = 24000.00, updated_at = ? WHERE seller_id = ?`).run(now, sellerArjunId);
  db.prepare(`UPDATE seller_wallets SET total_earnings = 19400.00, available_balance = 9400.00, pending_payout = 0, total_withdrawn = 10000.00, updated_at = ? WHERE seller_id = ?`).run(now, sellerRohanId);

  db.prepare(`
    INSERT INTO wallet_transactions (id, seller_id, type, amount, reference_id, description, created_at)
    VALUES ('wtx_1', ?, 'sale_earning', 809.1, ?, 'Net earning from order MPT-2026-1001 (10% commission deducted)', ?)
  `).run(sellerMeeraId, seedOrderId, now);

  db.prepare(`
    INSERT INTO payout_requests (id, seller_id, amount, method, account_details, status, requested_at)
    VALUES ('pyo_seed_1', ?, 2500, 'UPI / Bank Transfer', 'meera.iyer@okaxis', 'pending', ?)
  `).run(sellerMeeraId, now);

  // Notifications
  createNotification(buyerId, 'Study pack ready to download', 'Mechanics & Wave Optics Visual Study Pack is available in your Purchases library.', 'download', '/buyer');
  createNotification(buyerId, 'BOGO offer active', 'Buy IIT JEE Mathematics Complete Notes and get 5 Years Question Solutions free.', 'promo', '/offers');
  createNotification(sellerMeeraId, 'New sale completed', 'Your study pack sold in order MPT-2026-1001. Rs 809.10 credited after 10% commission.', 'sale', '/seller');
  createNotification(sellerRohanId, 'Submission under review', 'Operating Systems Scheduling & Deadlocks Deck is awaiting admin moderation.', 'moderation', '/seller');
  createNotification(adminId, '1 product awaiting moderation', 'Operating Systems Scheduling & Deadlocks Deck is ready for review in the moderation queue.', 'admin', '/admin');
  createNotification(adminId, '1 payout request pending', 'Prof. Meera Iyer requested a payout of Rs 2,500.', 'finance', '/admin');

  logAudit(adminId, 'seed_initialized', 'system', null, 'Initial marketplace catalog, users, offers, and settings seeded.');
}
