/**
 * Adres powrotu logowania OAuth (punkt B przeglądu bezpieczeństwa 3.12.2026). Rejestracja klientów OAuth jest otwarta
 * (tego wymaga konektor w claude.ai), więc bez tej listy ktoś mógłby zarejestrować „klienta” z powrotem na swoją stronę
 * i podsunąć trenerowi link „Połącz”: po zgodzie i logowaniu Google dostałby dostęp jak panel. Wpuszczamy tylko powrót
 * do Claude: https, host dokładnie z listy, bez portu i danych logowania w adresie.
 */
export const POWROT_HOSTY = ['claude.ai', 'claude.com'];

export function powrotOk(uri) {
  let u; try { u = new URL(String(uri || '')); } catch (e) { return false; }
  return u.protocol === 'https:' && !u.port && !u.username && !u.password && POWROT_HOSTY.indexOf(u.hostname) >= 0;
}
