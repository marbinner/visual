// Mutopia edition IDs, also the keys used in shared links.
export const catalog = [
  ['59', 'Bach · Invention No. 13'],
  ['61', 'Bach · Invention No. 8'],
  ['142', 'Bach · Sinfonia No. 1'],
  ['937', 'Beethoven · Appassionata III'],
  ['295', 'Beethoven · Pathétique II'],
  ['497', 'Beethoven · Symphony No. 5, piano'],
  ['468', 'Chopin · Prelude in E minor'],
  ['471', 'Chopin · Raindrop Prelude'],
  ['743', 'Chopin · Revolutionary Étude'],
  ['1777', 'Debussy · Arabesque No. 1'],
  ['1778', 'Debussy · Clair de lune'],
  ['23', 'Joplin · Maple Leaf Rag'],
  ['263', 'Joplin · The Entertainer'],
  ['2034', 'Mozart · Fantasia in D minor'],
  ['108', 'Mozart · Rondo alla turca'],
  ['37', 'Satie · Gymnopédie No. 1'],
  ['38', 'Satie · Gymnopédie No. 2'],
  ['1030', 'Schubert · Erlkönig'],
  ['504', 'Schumann · Träumerei'],
  ['1806', 'Tchaikovsky · March of the Wooden Soldiers'],
  ['896', 'Tchaikovsky · Swan Lake, Neapolitan Dance'],
] as const;
export const source = (id: string) => 'https://www.mutopiaproject.org/cgibin/piece-info.cgi?id=' + id;
export const scoreIDs = ['free', 'local', 'original', ...catalog.map(([id]) => id)];
