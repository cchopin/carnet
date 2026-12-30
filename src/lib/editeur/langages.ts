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
import { assembleur } from "./assembleur";

/** Chaque langage et les étiquettes qui le désignent, en minuscules. */
const TABLE: [Language, string][] = [
  // « sql » sans précision est coloré comme du T-SQL (SQL Server).
  [sql({ dialect: MSSQL }).language, "sql tsql mssql"],
  [sql({ dialect: PostgreSQL }).language, "postgres postgresql pgsql psql"],
  [sql({ dialect: MySQL }).language, "mysql mariadb"],
  [sql({ dialect: PLSQL }).language, "plsql oracle"],
  [StreamLanguage.define(shell), "bash sh shell zsh console"],
  [StreamLanguage.define(powerShell), "powershell pwsh ps1 ps"],
  [pythonLanguage, "python py"],
  [jsonLanguage, "json jsonc"],
  [yamlLanguage, "yaml yml"],
  [StreamLanguage.define(toml), "toml"],
  [StreamLanguage.define(diff), "diff patch"],
  [StreamLanguage.define(dockerFile), "dockerfile docker"],
  // L'analyseur du C++ lit aussi le C.
  [cppLanguage, "c h cpp c++ cc cxx hpp"],
  [StreamLanguage.define(csharp), "csharp c# cs"],
  [StreamLanguage.define(objectiveC), "objectivec objective-c objc"],
  [StreamLanguage.define(assembleur), "asm assembly assembler nasm masm x86asm"],
  [rustLanguage, "rust rs"],
  [goLanguage, "go golang"],
  [javaLanguage, "java"],
  [StreamLanguage.define(kotlin), "kotlin kt"],
  [StreamLanguage.define(scala), "scala"],
  [StreamLanguage.define(groovy), "groovy gradle"],
  [StreamLanguage.define(dart), "dart"],
  [StreamLanguage.define(swift), "swift"],
  [javascriptLanguage, "javascript js mjs cjs node"],
  [jsxLanguage, "jsx"],
  [typescriptLanguage, "typescript ts"],
  [tsxLanguage, "tsx"],
  [html().language, "html htm svelte vue"],
  [cssLanguage, "css"],
  [StreamLanguage.define(xml), "xml svg xaml plist"],
  // Un extrait de PHP commence rarement par « <?php ».
  [php({ plain: true }).language, "php"],
  [StreamLanguage.define(ruby), "ruby rb"],
  [StreamLanguage.define(perl), "perl pl"],
  [StreamLanguage.define(lua), "lua"],
  [StreamLanguage.define(r), "r"],
  [StreamLanguage.define(haskell), "haskell hs"],
  [StreamLanguage.define(vb), "vb vbnet"],
  [StreamLanguage.define(vbScript), "vbscript vbs vba"],
  [StreamLanguage.define(properties), "ini properties conf env"],
  [StreamLanguage.define(nginx), "nginx"],
  [StreamLanguage.define(cmake), "cmake"],
];

const LANGAGES = new Map(TABLE.flatMap(([langage, noms]) => noms.split(" ").map((nom) => [nom, langage] as const)));

/** Langage d'un bloc de code d'après son étiquette (« sql », « PowerShell {1,3} », etc.). */
export function langageDuBloc(etiquette: string): Language | null {
  return LANGAGES.get(etiquette.trim().split(/[\s{,]/)[0].toLowerCase()) ?? null;
}
