// Payment-method privacy, used for scans (gemini.ts) and for saves (validate.ts).

const DIGIT = /\p{Nd}/u;
const DIGITS = /\p{Nd}/gu;
const MASK_ONLY = /^[*•#xX-]*$/;
const TWO_MASKS = /[*•#xX]{2}/;

/**
 * The payment method keeps the type only (VISA, NETS, Cash): every card number, masked or partial
 * ("VISA ****1234", "MASTER 6231", "XXXX-XXXX-1005"), is removed. Shang, 3 Dec: never save personal details.
 * Digits of any script are removed (Codex task-05 S2). Then each whitespace-separated word that is left with
 * only mask characters and dashes is dropped, if it held a digit or is a mask ("****", "XXXX-").
 * Every step is a single pass with no nested repetition, so the work is linear in the input (Codex task-05 S4).
 */
export function stripCardDigits(s: string): string {
  const kept: string[] = [];
  for (const word of s.split(/\s+/)) {
    const rest = word.replace(DIGITS, "");
    const isCardPart = MASK_ONLY.test(rest) && (DIGIT.test(word) || TWO_MASKS.test(rest));
    if (!isCardPart) kept.push(rest);
  }
  return kept.join(" ");
}
