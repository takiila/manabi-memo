export function parseAllowedAccountEmails(value: string | undefined) {
  if (!value?.trim()) return [];
  return [...new Set(value
    .split(/[,;\n]/)
    .map((email) => email.trim().toLocaleLowerCase("en-US"))
    .filter(Boolean))];
}

export function accountEmailAllowed(email: string) {
  const allowed = parseAllowedAccountEmails(process.env.ALLOWED_ACCOUNT_EMAILS);
  if (!allowed.length) return process.env.VERCEL !== "1";
  return allowed.length <= 3 && allowed.includes(email.trim().toLocaleLowerCase("en-US"));
}

export function allowedAccountConfigurationValid(value: string | undefined) {
  return parseAllowedAccountEmails(value).length <= 3;
}
