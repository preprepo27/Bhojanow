const PICTURES: [RegExp, string][] = [
  [/dosa|pesarattu|uttapam/i, 'dosa'],
  [/idli|vada|pongal/i, 'idli'],
  [/coffee|tea|chai|lassi/i, 'coffee'],
  [/meals|thali/i, 'meals'],
  [/biryani|pulao|rice/i, 'biryani'],
  [/prawn|royyala|fish/i, 'prawns'],
  [/mutton|lamb|keema/i, 'mutton'],
  [/^chicken$|tandoori|kebab|tikka|fry|65/i, 'chicken'],
  [/naan|roti|kulcha|paratha/i, 'naan'],
  [/masala|makhani|dal|curry|paneer|chicken/i, 'curry'],
  [/south indian|tiffin/i, 'dosa'],
  [/andhra|telangana|hyderabad/i, 'biryani'],
  [/north indian|punjabi/i, 'curry'],
];

/** Chooses a drawing from the words in a dish or cuisine name. */
export function picture(text: string): string {
  return 'food/' + (PICTURES.find(([words]) => words.test(text))?.[1] ?? 'dish') + '.svg';
}
