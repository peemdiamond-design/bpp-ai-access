// ChatGPT Business (formerly "ChatGPT Team") model and feature guide.
// Compiled from OpenAI's official pages on 3 Dec 2026 — update AS_OF and the numbers when OpenAI changes them.
//   https://help.openai.com/en/articles/12003714-chatgpt-business-models-limits
//   https://openai.com/business/chatgpt-pricing/
//   https://help.openai.com/en/articles/11391654-chatgpt-business-release-notes

export const AS_OF = '3 ธ.ค. 2569';

export const SOURCES = [
  { label: 'OpenAI Help: ChatGPT Business models and limits', url: 'https://help.openai.com/en/articles/12003714-chatgpt-business-models-limits' },
  { label: 'OpenAI: ChatGPT Business pricing', url: 'https://openai.com/business/chatgpt-pricing/' },
  { label: 'OpenAI Help: ChatGPT Business release notes', url: 'https://help.openai.com/en/articles/11391654-chatgpt-business-release-notes' },
];

export interface ChatMode {
  id: string;
  name: string;
  engine: string;
  speed: 1 | 2 | 3 | 4 | 5; // 5 = fastest
  depth: 1 | 2 | 3 | 4 | 5; // 5 = deepest reasoning
  tagline: string;
  bestFor: string[];
  context: string;
  quota: string;
  tip?: string;
}

/** The GPT-6 effort levels in the ordinary chat model picker. */
export const CHAT_MODES: ChatMode[] = [
  {
    id: 'instant', name: 'Instant', engine: 'GPT-6 Sol', speed: 5, depth: 1,
    tagline: 'ตอบทันที ใช้ได้แทบไม่จำกัด',
    bestFor: ['ถาม–ตอบทั่วไป', 'แปลข้อความสั้น', 'ปรับสำนวน ตรวจคำผิด', 'ร่างข้อความ LINE / อีเมลสั้น'],
    context: '~40 หน้า (54K โทเคน)',
    quota: 'แทบไม่จำกัด (มีระบบกันการใช้ผิดวัตถุประสงค์)',
    tip: 'ถ้าเปิด "Higher intelligence" ในการตั้งค่า ระบบอาจคิดเพิ่มเองอัตโนมัติ ซึ่งจะใช้โควตาการคิด',
  },
  {
    id: 'medium', name: 'Medium', engine: 'GPT-6 Sol', speed: 4, depth: 2,
    tagline: 'คิดแบบมาตรฐาน สมดุลที่สุด',
    bestFor: ['ร่างบันทึกข้อความ / หนังสือราชการ', 'สรุปเอกสารยาวหลายสิบหน้า', 'ทำแผนบทเรียน ข้อสอบ'],
    context: '~320 หน้า (256K โทเคน)',
    quota: 'ใช้โควตาการคิด — OpenAI ไม่ประกาศตัวเลขตายตัว',
  },
  {
    id: 'high', name: 'High', engine: 'GPT-6 Sol', speed: 3, depth: 3,
    tagline: 'คิดเชิงลึก ไล่เหตุผลละเอียด',
    bestFor: ['วิเคราะห์ข้อมูล Excel / ทำกราฟ', 'เทียบระเบียบหลายฉบับ', 'วางแผนการฝึกหลายสัปดาห์'],
    context: '~320 หน้า (256K โทเคน)',
    quota: 'ใช้โควตาการคิด — OpenAI ไม่ประกาศตัวเลขตายตัว',
  },
  {
    id: 'xhigh', name: 'Extra High', engine: 'GPT-6 Sol', speed: 2, depth: 4,
    tagline: 'คิดลึกที่สุดในโหมดปกติ',
    bestFor: ['โจทย์หลายขั้นตอน คำนวณซับซ้อน', 'ตรวจตรรกะ หาจุดขัดแย้งในเอกสาร', 'งานที่ผิดไม่ได้แต่ไม่ถึงขั้นใช้ Pro'],
    context: '~320 หน้า (256K โทเคน)',
    quota: 'ใช้โควตาการคิด — ใช้เวลาตอบนานที่สุดในกลุ่มนี้',
  },
  {
    id: 'pro', name: 'Pro', engine: 'GPT-6 Pro (GPT-6 Astra)', speed: 1, depth: 5,
    tagline: 'ความแม่นยำสูงสุด โควตาจำกัดมาก',
    bestFor: ['ตรวจร่างระเบียบ / คำสั่งสำคัญ', 'งานวิเคราะห์ที่ต้องรอบคอบที่สุด', 'โจทย์ที่โหมดอื่นตอบไม่ได้'],
    context: '~320 หน้า (256K โทเคน)',
    quota: 'Standard 15 ข้อความ/เดือน · Premium 50 ข้อความ/สัปดาห์',
    tip: 'โควตา Pro ใช้ร่วมกับ GPT-5.6 Sol Pro — เก็บไว้ใช้กับงานสำคัญจริง ๆ',
  },
];

export interface AgentModel {
  name: string;
  role: string;
  min: number;
  max: number;
}

/** Models for ChatGPT Work (agentic tasks) and Codex, with OpenAI's per-5-hour estimates for Standard seats. */
export const AGENT_MODELS: AgentModel[] = [
  { name: 'GPT-6 Astra', role: 'โมเดลแนวหน้า งานซับซ้อนที่สุด', min: 5, max: 45 },
  { name: 'GPT-5.6 Sol', role: 'รุ่นก่อนหน้า (ยังเลือกใช้ได้)', min: 10, max: 100 },
  { name: 'GPT-6 / 6.1 Sol', role: 'เหตุผลดี เร็ว ใช้งานประจำวัน', min: 15, max: 150 },
  { name: 'GPT-5.6 Terra', role: 'รุ่นก่อนหน้า', min: 25, max: 200 },
  { name: 'GPT-6.1 Terra', role: 'มองภาพ ใช้คอมพิวเตอร์ งานเขียน', min: 35, max: 285 },
  { name: 'GPT-5.6 Luna', role: 'เบาที่สุด โควตาสูงสุด', min: 250, max: 2000 },
];

export const SEAT_COMPARE: { item: string; standard: string; premium: string }[] = [
  { item: 'ราคา (รายปี / รายเดือน)', standard: '$20 / $25 ต่อคน/เดือน', premium: '$100 / $125 ต่อคน/เดือน' },
  { item: 'แชต Instant', standard: 'แทบไม่จำกัด', premium: 'แทบไม่จำกัด' },
  { item: 'โหมด Pro', standard: '15 ข้อความ/เดือน', premium: '50 ข้อความ/สัปดาห์' },
  { item: 'งาน Work / Codex', standard: 'โควตามาตรฐาน + จำกัดราย 5 ชม.', premium: 'มากกว่า 5 เท่า ไม่จำกัดราย 5 ชม. รีเซ็ตรายสัปดาห์' },
  { item: 'GPT-6 Astra ใน Work / Codex', standard: 'ใช้ได้จำกัด', premium: 'ใช้ได้เต็มโควตา' },
  { item: 'สนทนาด้วยเสียง', standard: 'สูงสุด 3 ชม./วัน', premium: 'สูงสุด 15 ชม./วัน' },
  { item: 'เมื่อโควตาหมด', standard: 'รอรีเซ็ต หรือใช้เครดิตที่หน่วยซื้อเพิ่ม', premium: 'รอรีเซ็ต หรือใช้เครดิตที่หน่วยซื้อเพิ่ม' },
];

export interface Feature {
  name: string;
  what: string;
  example: string;
  limit: string;
}

export const FEATURES: Feature[] = [
  { name: 'ค้นเว็บ (Search)', what: 'ค้นข้อมูลล่าสุดจากอินเทอร์เน็ต พร้อมลิงก์ที่มา', example: 'หาข่าว/ประกาศล่าสุดของหน่วยงานรัฐ', limit: 'รวมในแชต' },
  { name: 'Deep research', what: 'ค้นคว้าหลายแหล่งอัตโนมัติ แล้วเขียนรายงานยาวพร้อมอ้างอิง ใช้เวลาหลายนาที', example: 'รายงานแนวทางการฝึกของต่างประเทศ', limit: 'มีโควตา — ไม่ประกาศตัวเลข' },
  { name: 'อ่านไฟล์ & วิเคราะห์ข้อมูล', what: 'อัปโหลด PDF / Word / Excel / CSV ให้สรุป คำนวณ ทำกราฟ', example: 'สรุปคะแนนยิงปืนรายกองร้อยเป็นกราฟ', limit: 'มีลิมิตขนาดไฟล์ — ไม่ประกาศในหน้านี้' },
  { name: 'มองภาพ (Vision)', what: 'อ่านข้อความจากภาพถ่าย / สแกน อธิบายแผนผังหรือภาพ', example: 'ถอดข้อความจากหนังสือที่สแกนมา', limit: 'รวมในแชต' },
  { name: 'สร้างภาพ', what: 'สร้างภาพประกอบ อินโฟกราฟิก โปสเตอร์ จากคำบรรยาย', example: 'ภาพประกอบประชาสัมพันธ์การฝึก', limit: 'มีโควตา — ไม่ประกาศตัวเลข' },
  { name: 'Projects (แชร์ได้)', what: 'รวมแชต ไฟล์ และคำสั่งของงานเดียวกันไว้ที่เดียว แชร์ให้เพื่อนร่วมงาน', example: 'โปรเจกต์ "หลักสูตรครูฝึก 2570"', limit: '—' },
  { name: 'สนทนาด้วยเสียง + วิดีโอ', what: 'พูดคุยแบบเรียลไทม์ เปิดกล้องให้ AI ดูสิ่งตรงหน้า', example: 'ซ้อมพูดบรรยายภาษาอังกฤษ', limit: 'Standard 3 ชม./วัน · Premium 15 ชม./วัน' },
  { name: 'Record mode', what: 'บันทึกเสียงการประชุม แล้วสรุปประเด็นและงานที่ต้องทำ', example: 'สรุปการประชุมประจำสัปดาห์', limit: '—' },
  { name: 'Memory', what: 'จำบริบทและความชอบของผู้ใช้ ข้ามแชตได้', example: 'จำรูปแบบหนังสือราชการที่ใช้บ่อย', limit: 'ปิดได้ในการตั้งค่า' },
  { name: 'งานตั้งเวลา (Scheduled tasks)', what: 'สั่งให้ AI ทำงานซ้ำตามเวลา แล้วแจ้งผล', example: 'สรุปข่าวความมั่นคงชายแดนทุกเช้า', limit: '—' },
  { name: 'ChatGPT Work & เอเจนต์', what: 'มอบงานหลายขั้นตอนให้ AI ทำเองบนเดสก์ท็อป เว็บ และมือถือ', example: 'รวบรวมข้อมูลหลายเว็บแล้วทำสไลด์', limit: 'โควตา Work/Codex (ดูกราฟด้านบน)' },
  { name: 'Codex', what: 'เขียน แก้ และอธิบายโค้ด / สคริปต์', example: 'สคริปต์รวมไฟล์ Excel หลายไฟล์', limit: 'โควตา Work/Codex' },
  { name: 'เชื่อมแอป (Connectors)', what: 'ดึงข้อมูลจาก Google Workspace, Microsoft 365, Slack, GitHub', example: 'ค้นไฟล์ใน Google Drive ของหน่วย', limit: 'ผู้ดูแลต้องเปิดให้ · ห้ามเชื่อมระบบที่มีข้อมูลลับ' },
  { name: 'ส่วนเสริม Office', what: 'ใช้ ChatGPT ใน Excel / Word / PowerPoint / Google Sheets', example: 'ให้ AI จัดรูปแบบตารางใน Excel โดยตรง', limit: '—' },
  { name: 'Custom GPTs', what: 'ผู้ช่วยเฉพาะทางที่สร้างเอง', example: '—', limit: 'OpenAI ประกาศจะยกเลิก ย้ายไปใช้ Plugins แทน' },
];

export const TASK_GUIDE: { task: string; use: string; why: string }[] = [
  { task: 'ถามสั้น ๆ แปลข้อความ ปรับสำนวน', use: 'Instant', why: 'เร็วที่สุด ไม่กินโควตาการคิด' },
  { task: 'ร่างบันทึกข้อความ / หนังสือราชการ', use: 'Medium', why: 'ภาษาเป็นทางการ เรียบเรียงดีกว่า Instant' },
  { task: 'สรุปเอกสารยาวเกิน ~40 หน้า', use: 'Medium ขึ้นไป', why: 'Instant รับข้อความได้ราว 40 หน้า โหมดคิดรับได้ราว 320 หน้า' },
  { task: 'วิเคราะห์ Excel ทำกราฟ หาค่าผิดปกติ', use: 'High', why: 'ต้องคำนวณและไล่เหตุผลหลายขั้น' },
  { task: 'วางแผนการฝึก / หลักสูตรหลายสัปดาห์', use: 'High', why: 'ต้องคุมความสอดคล้องทั้งแผน' },
  { task: 'ตรวจหาจุดขัดแย้งในเอกสารหลายฉบับ', use: 'Extra High', why: 'คิดละเอียดที่สุดในโหมดปกติ' },
  { task: 'งานสำคัญที่ต้องแม่นยำที่สุด', use: 'Pro', why: 'แม่นที่สุด แต่โควตาน้อย ใช้เมื่อจำเป็น' },
  { task: 'ค้นคว้าทำรายงานพร้อมอ้างอิง', use: 'Deep research', why: 'ค้นหลายแหล่งและอ้างอิงให้เอง' },
  { task: 'ประชุม / สัมมนา', use: 'Record mode', why: 'บันทึกแล้วสรุปให้อัตโนมัติ' },
  { task: 'งานที่ทำซ้ำทุกวัน / ทุกสัปดาห์', use: 'Scheduled tasks', why: 'ตั้งครั้งเดียว AI ทำให้ตามเวลา' },
];
