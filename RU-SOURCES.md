# Russian duas and adhkar — sources

Every Russian text in `/public/static/adhkar.json` and `/public/static/duas.json`
comes from one published translation, item by item:

**«Молитвы из Корана и Сунны»** — русский перевод книги Саида ибн Али ибн Вахфа
аль-Кахтани «Хисн аль-Муслим мин азкар аль-Китаб ва-с-Сунна» («Крепость
муслиманина»), издание IslamHouse.com.

- PDF: https://d1.islamhouse.com/data/ru/ih_books/single/ru_Dua_iz_korana_i_sunny.pdf
- DOCX: https://d1.islamhouse.com/data/ru/ih_books/single/ru_Dua_iz_korana_i_sunny.docx
- Book page: https://b.islamhouse.com/ru/books/888254

`№ N` below is the numbered supplication in that book. Each item in the JSON
carries the same reference in `ruSrc` (translation) and `noteSrc` (explanation).
The explanations restate the book's own notes — when an item is said, how many
times, what it is for — and the app's own repeat counter. Nothing was
translated or explained from scratch.

## Adhkar sets

| Set | Item | Book № | Chapter in the book |
| --- | --- | --- | --- |
| waking | 1–4 | 1–4 | Слова поминания при пробуждении ото сна |
| after-prayer | 1–8 | 66–73 | Слова поминания Аллаха, произносимые после слов приветствия в конце молитвы |
| sleep | 1–13 | 99–111 | Слова поминания Аллаха, произносимые перед сном |
| istighfar | 1–6 | 248–253 | Просьба о прощении и покаяние |
| anxiety | 1–2 | 120–121 | Слова мольбы, произносимые, когда человеком овладевают беспокойство и грусть |
| anxiety | 3–6 | 122–125 | Слова мольбы, произносимые, когда человеком овладевает скорбь |
| travel | 1–5 | 206, 207, 212, 213, 214 | Слова мольбы садящегося верхом; отправляющегося в поездку; за уезжающего; возвеличение Аллаха в пути |
| salawat | 1–5 | 219–223 | О пользе вознесения мольбы за Пророка |

Cross-references inside the book: the three surahs of protection (№ 70) and
Ayat al-Kursi (№ 71) are quoted by number in the post-prayer and before-sleep
chapters, so those cards use the translation from № 70 and № 71.

## Duas

| Dua | Book № | Chapter |
| --- | --- | --- |
| anxiety | 120 | Беспокойство и грусть |
| distress | 122 | Скорбь |
| debt | 136 | Мольба о помощи в деле уплаты долга |
| travel | 207 | Отправляющийся в поездку |
| istikhara | 74 | Мольба во время молитвы испрашивания помощи |
| forgiveness | 79 | Саййид аль-истигфар (утро и вечер) |
| sleep | 70 | Три суры перед сном (глава «Перед сном», № 99, отсылает к № 70) |

## Morning and evening sets

These two sets already had Russian in the app before this change (the
Azkar-App dataset, MIT, Russian column). **Their Russian text is unchanged** —
only the short explanation was added, and each explanation is taken from the
matching item of the same book (numbers in `noteSrc`). If those translations
should be replaced with the IslamHouse text as well, it is the same mapping:
morning/evening items correspond to book № 75–98.

Two items have no source in the book, and their explanation says so:
the opening line of the morning and evening sets («Хвала Аллаху одному, и мир
и благословение тому, после которого нет пророка»). It is not in «Хисн
аль-Муслим» and its origin could not be established, so no explanation was
invented for it.
