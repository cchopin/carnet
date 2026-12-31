// Coloration des blocs de code : associe l'étiquette d'un bloc à un langage.

import { cppLanguage } from "@codemirror/lang-cpp";
import { cssLanguage } from "@codemirror/lang-css";
import { goLanguage } from "@codemirror/lang-go";
import { html } from "@codemirror/lang-html";
import { javaLanguage } from "@codemirror/lang-java";
import { javascriptLanguage, jsxLanguage, tsxLanguage, typescriptLanguage } from "@codemirror/lang-javascript";
import { jsonLanguage } from "@codemirror/lang-json";
import { php } from "@codemirror/lang-php";
import { pythonLanguage } from "@codemirror/lang-python";
import { rustLanguage } from "@codemirror/lang-rust";
import { MSSQL, MySQL, PLSQL, PostgreSQL, sql } from "@codemirror/lang-sql";
import { yamlLanguage } from "@codemirror/lang-yaml";
import { type Language, StreamLanguage } from "@codemirror/language";
import { csharp, dart, kotlin, objectiveC, scala } from "@codemirror/legacy-modes/mode/clike";
import { cmake } from "@codemirror/legacy-modes/mode/cmake";
import { diff } from "@codemirror/legacy-modes/mode/diff";
import { dockerFile } from "@codemirror/legacy-modes/mode/dockerfile";
import { groovy } from "@codemirror/legacy-modes/mode/groovy";
import { haskell } from "@codemirror/legacy-modes/mode/haskell";
import { lua } from "@codemirror/legacy-modes/mode/lua";
import { nginx } from "@codemirror/legacy-modes/mode/nginx";
import { perl } from "@codemirror/legacy-modes/mode/perl";
import { powerShell } from "@codemirror/legacy-modes/mode/powershell";
import { properties } from "@codemirror/legacy-modes/mode/properties";
import { r } from "@codemirror/legacy-modes/mode/r";
import { ruby } from "@codemirror/legacy-modes/mode/ruby";
import { shell } from "@codemirror/legacy-modes/mode/shell";
import { swift } from "@codemirror/legacy-modes/mode/swift";
import { toml } from "@codemirror/legacy-modes/mode/toml";
import { vb } from "@codemirror/legacy-modes/mode/vb";
import { vbScript } from "@codemirror/legacy-modes/mode/vbscript";
import { xml } from "@codemirror/legacy-modes/mode/xml";
import { tr } from "../langue";
import { assembleur } from "./assembleur";

const cpp = cppLanguage; // son analyseur lit aussi le C
const web = html().language;
const basic = StreamLanguage.define(vbScript);

/** Chaque langage : son nom, puis ses étiquettes en minuscules. Le menu d'un bloc écrit la première. */
const TABLE: [Language, string, string][] = [
  // « sql » sans précision est coloré comme du T-SQL (SQL Server).
  [sql({ dialect: MSSQL }).language, "SQL", "sql tsql mssql"],
  [sql({ dialect: PostgreSQL }).language, "PostgreSQL", "postgres postgresql pgsql psql"],
  [sql({ dialect: MySQL }).language, "MySQL", "mysql mariadb"],
  [sql({ dialect: PLSQL }).language, "PL/SQL", "plsql oracle"],
  [StreamLanguage.define(shell), "Shell", "bash sh shell zsh console"],
  [StreamLanguage.define(powerShell), "PowerShell", "powershell pwsh ps1 ps"],
  [pythonLanguage, "Python", "python py"],
  [jsonLanguage, "JSON", "json jsonc"],
  [yamlLanguage, "YAML", "yaml yml"],
  [StreamLanguage.define(toml), "TOML", "toml"],
  [StreamLanguage.define(diff), "Diff", "diff patch"],
  [StreamLanguage.define(dockerFile), "Dockerfile", "dockerfile docker"],
  [cpp, "C", "c h"],
  [cpp, "C++", "cpp c++ cc cxx hpp"],
  [StreamLanguage.define(csharp), "C#", "csharp c# cs"],
  [StreamLanguage.define(objectiveC), "Objective-C", "objectivec objective-c objc"],
  [StreamLanguage.define(assembleur), "Assembleur", "asm assembly assembler nasm masm x86asm"],
  [rustLanguage, "Rust", "rust rs"],
  [goLanguage, "Go", "go golang"],
  [javaLanguage, "Java", "java"],
  [StreamLanguage.define(kotlin), "Kotlin", "kotlin kt"],
  [StreamLanguage.define(scala), "Scala", "scala"],
  [StreamLanguage.define(groovy), "Groovy", "groovy gradle"],
  [StreamLanguage.define(dart), "Dart", "dart"],
  [StreamLanguage.define(swift), "Swift", "swift"],
  [javascriptLanguage, "JavaScript", "javascript js mjs cjs node"],
  [jsxLanguage, "JSX", "jsx"],
  [typescriptLanguage, "TypeScript", "typescript ts"],
  [tsxLanguage, "TSX", "tsx"],
  [web, "HTML", "html htm"],
  [web, "Svelte", "svelte"],
  [web, "Vue", "vue"],
  [cssLanguage, "CSS", "css"],
  [StreamLanguage.define(xml), "XML", "xml svg xaml plist"],
  // Un extrait de PHP commence rarement par « <?php ».
  [php({ plain: true }).language, "PHP", "php"],
  [StreamLanguage.define(ruby), "Ruby", "ruby rb"],
  [StreamLanguage.define(perl), "Perl", "perl pl"],
  [StreamLanguage.define(lua), "Lua", "lua"],
  [StreamLanguage.define(r), "R", "r"],
  [StreamLanguage.define(haskell), "Haskell", "haskell hs"],
  [StreamLanguage.define(vb), "Visual Basic", "vb vbnet"],
  [basic, "VBScript", "vbscript vbs"],
  [basic, "VBA", "vba"],
  [StreamLanguage.define(properties), "INI", "ini properties conf env"],
  [StreamLanguage.define(nginx), "Nginx", "nginx"],
  [StreamLanguage.define(cmake), "CMake", "cmake"],
];

/** Langage proposé dans le menu d'un bloc de code. */
export interface Proposition {
  nom: string;
  etiquette: string;
}

const LANGAGES = new Map(
  TABLE.flatMap(([langage, nom, etiquettes]) => {
    const [etiquette, ...autres] = etiquettes.split(" ");
    return [etiquette, ...autres].map((e) => [e, { langage, nom, etiquette }] as const);
  }),
);

/** Premier mot d'une étiquette : « PowerShell {1,3} » donne « PowerShell ». */
export const motEtiquette = (etiquette: string): string => /^[^\s{,]*/.exec(etiquette)![0];

const trouver = (etiquette: string) => LANGAGES.get(motEtiquette(etiquette.trim()).toLowerCase());
// Le seul nom qui se traduit.
const nomAffiche = (nom: string) => (nom === "Assembleur" ? tr("Assembleur") : nom);

/** Langage d'un bloc de code d'après son étiquette (« sql », « PowerShell {1,3} », etc.). */
export const langageDuBloc = (etiquette: string): Language | null => trouver(etiquette)?.langage ?? null;

/** Entrée du menu qui correspond à une étiquette, ou `undefined` si Carnet ne la connaît pas. */
export function propositionPour(etiquette: string): Proposition | undefined {
  const trouve = trouver(etiquette);
  return trouve && { nom: nomAffiche(trouve.nom), etiquette: trouve.etiquette };
}

/** Langages du menu, dans l'ordre alphabétique. */
export const langagesProposes = (): Proposition[] =>
  TABLE.map(([, nom, etiquettes]) => ({ nom: nomAffiche(nom), etiquette: etiquettes.split(" ")[0] })).sort((a, b) => a.nom.localeCompare(b.nom));
