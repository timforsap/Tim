// 系統內部叫你做「用戶」；俾你睇嗰陣一律變返「你」。
// 「啲用戶投訴」「用戶帳戶」呢類（你返工講嘅用戶）唔郁。
const YOU = /(?<![啲些個个位名新舊旧嘅的間间行])用[戶户](?!投訴|投诉|帳|账|資料|资料|名|端|體驗|体验|數據|数据|介面|界面|報|报|群|服務|服务|登入|登录|反映|反馈|反饋|權限|权限|測試|测试)/g;
export const youText = (s) => String(s ?? '').replace(YOU, '你');
// 你改完一段文字：將「你」還原做內部寫法，免得角色讀返以為係講緊佢自己
export const fromYou = (orig, typed) => (typed === youText(orig) ? String(orig ?? '') : youText(orig) !== String(orig ?? '') ? typed.replace(/你(?!哋|们|們)/g, '用戶') : typed);
// 行程表寫咗「同用戶見面」：朝早寫定，唔知你哋幾時散，所以淨係當佢出咗街
const MEET = /(同|和|跟|見|见|約|约|等|陪|送|接).{0,4}用[戶户]/;
export const planActivity = (a) => (MEET.test(String(a ?? '')) ? '出咗街' : youText(a));
