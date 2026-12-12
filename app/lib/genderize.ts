export type Gender = 'male' | 'female';

/**
 * Окончания по полу: «оставил(а)» → «оставил» / «оставила», «пакінуў(ла)» → «пакінуў» / «пакінула».
 * Пол неизвестен или скрыт — строка как есть. Применять к шаблону до подстановки имён.
 */
export function genderize(text: string, gender?: Gender | string | null): string {
  if (gender === 'female') {
    return text.replace(/ў\((ла)\)/gu, '$1').replace(/\(([^()\s{}]{1,3})\)/gu, '$1');
  }
  if (gender === 'male') {
    return text.replace(/\([^()\s{}]{1,3}\)/gu, '');
  }
  return text;
}
