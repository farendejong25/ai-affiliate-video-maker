// Katalog karakter suara. Setiap provider memetakan karakter ke voice miliknya.
export const VOICE_CHARACTERS = [
  { id: "female_natural", label: "Perempuan Natural", description: "Hangat dan jelas untuk review produk" },
  { id: "male_natural", label: "Laki-laki Natural", description: "Tenang, meyakinkan, cocok untuk penjelasan" },
  { id: "energetic", label: "Energik Promosi", description: "Semangat dan cepat untuk flash sale" },
  { id: "relaxed", label: "Santai & Elegan", description: "Lembut dan premium untuk produk lifestyle" },
];

export const isValidCharacter = (id) => VOICE_CHARACTERS.some((v) => v.id === id);
