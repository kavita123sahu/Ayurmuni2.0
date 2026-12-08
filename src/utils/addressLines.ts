/** "42" + "Opus Medi" → "42, Opus Medi". Keeps the building number on the first line. */
export const composeStreetLine = (
  streetNumber: string,
  premise: string,
  route: string,
  fallback = '',
): string => {
  const number = String(streetNumber || '').trim();
  const building = String(premise || '').trim();
  const road = String(route || '').trim();
  const spare = String(fallback || '').trim();

  if (number && building) return `${number}, ${building}`;
  if (number && road) return `${number} ${road}`.replace(/\s+/g, ' ').trim();
  if (building) return building;
  if (number) return number;
  if (road) return road;
  return spare;
};

/** Indian PIN: exactly 6 digits, and the first digit is 1–9. */
export const isIndianPincodeShape = (value: string): boolean =>
  /^[1-9]\d{5}$/.test(String(value || '').replace(/\D/g, ''));

/** The lookup result must be this pincode, not a nearby or partial match. */
export const pincodeMatchesResult = (
  requested: string,
  returned?: string | null,
): boolean => {
  const want = String(requested || '').replace(/\D/g, '');
  const got = String(returned || '').replace(/\D/g, '');
  if (!isIndianPincodeShape(want) || !got) return false;
  return got === want;
};

/** Put a house number in front of a place name when the name does not already include it. */
export const withBuildingNumber = (line: string, streetNumber: string): string => {
  const number = String(streetNumber || '').trim();
  const text = String(line || '').trim();
  if (!number) return text;
  if (!text) return number;
  if (text.toLowerCase().includes(number.toLowerCase())) return text;
  return `${number}, ${text}`;
};
