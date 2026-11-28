// قائمة الخطوط المدمجة (بيانات فقط، بلا ملفات CSS)
export const FONTS = [
  { id: 'Cairo', label: 'القاهرة', kind: 'حديث' },
  { id: 'Amiri', label: 'الأميري (نسخ)', kind: 'نسخ' },
  { id: 'Aref Ruqaa', label: 'رقعة', kind: 'رقعة' },
  { id: 'Noto Nastaliq Urdu', label: 'نستعليق', kind: 'فارسي', lh: 1.9 },
  { id: 'Layla Thuluth', label: 'ثلث', kind: 'ثلث', bold: false, lh: 1.8 },
  { id: 'Layla Diwani', label: 'ديواني', kind: 'ديواني', bold: false, lh: 1.8 },
  { id: 'Satare Kufic', label: 'كوفي مربع', kind: 'كوفي', bold: false },
  // الخطوط اللطيفة الحديثة: مخفية حتى يختار علي منها من «الخطوط» (كما في كلمة)
  { id: 'El Messiri', label: 'المسيري', kind: 'هندسي', soft: true },
  { id: 'Reem Kufi', label: 'ريم كوفي', kind: 'كوفي', soft: true },
  { id: 'Lalezar', label: 'لاله‌زار', kind: 'عريض', bold: false, soft: true },
  { id: 'Jomhuria', label: 'جمهورية', kind: 'عريض', bold: false, scale: 1.5, soft: true },
];
// مخفية افتراضيًا حتى يختارها المستخدم
export const SOFT_FONTS = FONTS.filter((f) => f.soft).map((f) => f.id);
export const fontInfo = (id) => FONTS.find((f) => f.id === id) || FONTS[0];

