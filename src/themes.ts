export interface Theme {
  id: string;
  name: string;
  desc: string;
  swatch: [string, string]; // [main dark, accent]
}

export const THEMES: Theme[] = [
  { id: 'bpp', name: 'ตชด. ม่วง–ทอง', desc: 'โทนสีม่วงตามตรา ตชด.', swatch: ['#2a1245', '#ddb94a'] },
  { id: 'navy', name: 'กรมท่า–ทอง', desc: 'โทนราชการดั้งเดิม เป็นทางการ', swatch: ['#0b1f3a', '#ddb94a'] },
  { id: 'forest', name: 'เขียวพราง–ทราย', desc: 'โทนภาคสนาม ตชด. สุขุม', swatch: ['#13291b', '#d8bd84'] },
  { id: 'royal', name: 'น้ำเงิน–ฟ้า', desc: 'ทันสมัย สว่าง ดูเป็นเทคโนโลยี', swatch: ['#0d2560', '#86bdfb'] },
  { id: 'tactical', name: 'ดำ–ส้มยุทธวิธี', desc: 'เข้ม คมชัด แบบห้องปฏิบัติการ', swatch: ['#17191c', '#f09d4a'] },
  { id: 'maroon', name: 'เลือดหมู–ทอง', desc: 'ขลัง เป็นพิธีการ', swatch: ['#3a0d16', '#ddb94a'] },
];

export const DEFAULT_THEME = 'navy';
const isTheme = (id?: string | null): id is string => !!id && THEMES.some((t) => t.id === id);

/** ?theme=<id> previews a theme for this browser session; otherwise the admin-chosen theme applies. */
export function resolveTheme(saved?: string): string {
  try {
    const q = new URLSearchParams(location.search).get('theme');
    if (q === 'reset') sessionStorage.removeItem('theme-preview');
    else if (isTheme(q)) sessionStorage.setItem('theme-preview', q);
    const preview = sessionStorage.getItem('theme-preview');
    if (isTheme(preview)) return preview;
  } catch { /* storage unavailable */ }
  if (isTheme(saved)) return saved;
  try { const last = localStorage.getItem('theme'); if (saved === undefined && isTheme(last)) return last; } catch { /* ignore */ }
  return DEFAULT_THEME;
}

/** Applies a theme and remembers it so the next load paints in the right colours immediately. */
export function applyTheme(id: string) {
  document.documentElement.dataset.theme = id;
  try { localStorage.setItem('theme', id); } catch { /* ignore */ }
}
