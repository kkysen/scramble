# Lexicons

These word lists aren't under the MIT License of the code.
Each is under the license of its source, and so are the packed copies of it that the app downloads.
The texts of the licenses are in [`licenses/`](licenses).

`scripts/buildLexicons.ts` builds them, and has the exact version of each source.
They are changed from their sources:
names, abbreviations, Roman numerals, and most single letters are taken out,
and the Hunspell dictionaries are expanded into all of their words.

## From other projects

| Lexicon              | Source                                                                                                                                   | License                                                      |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| `Brazilian`          | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/pt_BR), by Raimundo Santos Moura                                   | [LGPL 3](licenses/LGPL-3.0.txt)                              |
| `Bulgarian`          | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/bg_BG)                                                             | [GPL 2](licenses/GPL-2.0.txt)                                |
| `Danish (Dansk)`     | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/da_DK), by Stavekontrolden                                         | [GPL 2](licenses/GPL-2.0.txt)                                |
| `Dutch (Nederlands)` | [OpenTaal](https://github.com/OpenTaal/opentaal-wordlist)                                                                                | [BSD or CC BY 3.0](licenses/OpenTaal.txt)                    |
| `English`            | [Wordnik](https://github.com/wordnik/wordlist), and [SCOWL](https://github.com/en-wl/wordlist), from Debian's `wamerican` and `wbritish` | [MIT](licenses/Wordnik.txt), and [SCOWL](licenses/SCOWL.txt) |
| `French`             | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/fr_FR), by Olivier R.                                              | [MPL 2](licenses/MPL-2.0.txt)                                |
| `Italian`            | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/it_IT), by LibreItalia, and Debian's `witalian`                    | [GPL 3](licenses/GPL-3.0.txt)                                |
| `German`, `Swiss`    | [`enz/german-wordlist`](https://github.com/enz/german-wordlist)                                                                          | CC0                                                          |
| `Spanish`            | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/es), by RLA-ES                                                     | [GPL 3](licenses/GPL-3.0.txt)                                |
| `Swedish (Svenska)`  | [LibreOffice](https://github.com/LibreOffice/dictionaries/tree/master/sv_SE), by Göran Andersson                                         | [LGPL 3](licenses/LGPL-3.0.txt)                              |

The LGPL 3 adds to the [GPL 3](licenses/GPL-3.0.txt).

## From Debian

Each package's page links to its copyright file.

| Lexicon                       | Package                                                                  | License                       |
| ----------------------------- | ------------------------------------------------------------------------ | ----------------------------- |
| `Bokmaal (Bokmål, Norsk)`     | [`wnorwegian`](https://packages.debian.org/sid/wnorwegian)               | [GPL](licenses/GPL-2.0.txt)   |
| `Catala (Catalan)`            | [`wcatalan`](https://packages.debian.org/sid/wcatalan)                   | [GPL 2](licenses/GPL-2.0.txt) |
| `Esperanto`                   | [`wesperanto`](https://packages.debian.org/sid/wesperanto)               | [GPL 2](licenses/GPL-2.0.txt) |
| `Faroese (Foeroyskt)`         | [`wfaroese`](https://packages.debian.org/sid/wfaroese)                   | [GPL 2](licenses/GPL-2.0.txt) |
| `Galician Minimos (Galician)` | [`wgalician-minimos`](https://packages.debian.org/sid/wgalician-minimos) | [GPL 2](licenses/GPL-2.0.txt) |
| `Nynorsk`                     | [`wnorwegian`](https://packages.debian.org/sid/wnorwegian)               | [GPL](licenses/GPL-2.0.txt)   |
| `Polish`                      | [`wpolish`](https://packages.debian.org/sid/wpolish)                     | [GPL 2](licenses/GPL-2.0.txt) |
| `Portuguese`                  | [`wportuguese`](https://packages.debian.org/sid/wportuguese)             | [GPL 2](licenses/GPL-2.0.txt) |
| `Ukrainian`                   | [`wukrainian`](https://packages.debian.org/sid/wukrainian)               | [GPL 2](licenses/GPL-2.0.txt) |
