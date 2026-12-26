export function assetUrl(
  relativePath: string,
  baseUrl: string = import.meta.env.BASE_URL || "/",
): string {
  const normalizedBase = baseUrl || "/";
  return `${normalizedBase.endsWith("/") ? normalizedBase : `${normalizedBase}/`}${relativePath}`;
}
