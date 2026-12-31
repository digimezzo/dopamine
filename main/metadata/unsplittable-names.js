// Whitelist based on https://emby.media/community/index.php?/topic/90915-whitelist-request-for-artists-with-slash-in-name/
const UNSPLITTABLE_METADATA = [
    'AC/DC',
    'De/Vision',
    'Ghost/Light',
    'Axwell /\\ Ingrosso',
    'LOONA 1/3',
    'TR/ST',
    'AU/RA',
    '+/-',
    'A/N【eɪ-ɛn】',
    'Akron/Family',
    'Akron/Family & Angels of Light',
    'AM/FM',
    'Ashes/Dust',
    'B/B/S/',
    'BLCK/MRKT/RGNS',
    'Body/Gate/Head',
    'Body/Head',
    'Born/Dead',
    'Burger/Ink',
    'case/lang/veirs',
    'Chicago / London Underground',
    'Dakota/Dakota',
    'Dark/Light',
    'Decades/Failures',
    'The Denison/Kimball Trio',
    'D-W/L-SS',
    'F/i',
    'Friend / Enemy',
    'GZA/Genius',
    'I/O',
    'I/O3',
    'In/Humanity',
    'Love/Lust',
    'Mirror/Dash',
    'Model/Actress',
    'N/N',
    'Neither/Neither World',
    'P1/E',
    'Sick/Tired',
    't/e/u/',
    'tide/edit',
    'V/Vm',
    'White/Lichens',
    'White/Light',
    'Yamantaka // Sonic Titan',
    'GG/06',
    'Kiske/Somerville',
    'Black Forest/Black Sea',
    'Internal/External',
    'Pre/verse',
    'Fixmer/McCarthy',
    'Future/Past',
    'Voigt/465',
    'K/DA',
    'm/a/r/r/s',
    "Jizzy Pearl's Love/Hate",
    'Love/Hate',
    'Turilli/Lione Rhapsody',
    '11/5',
    'Kossoff/Kirke/Tetsu/Rabbit',
    'ADD/C',
    'Green/Blue',
    'Cloak/Dagger',
    'Needles//Pins',
    'ИO///sé',
    '20/20',
    'Sko/Torp',
    'Bremer/McCoy',
    '이달의 소녀 1/3',
    '11/29',
    '60/60',
    'Lil 1/2 Dead',
    'Hunter/Game',
    'Frankfurt/Main Underground United',
    '11/5',
    '.com/kill',
    'The 2/3rds',
    'A/T/O/S',
    'a / / w a y s',
    'PERMANENT//ZEIMP',
    '//◭// ｈｄ ｎｅｔｓｃａｐｅ //◭//',
    '//turntboiフオレバー95',
    '☆滴☆ // D R O P L E T',
    'Infector http://',
    '•••// •/ // •//• • •/• ••• /// /•',
    'A l i c e //',
    'AIBA //',
    'CHAOS//BARISTA',
    'Vantage & The Myracle w/ Hibiya',
    'うさこ // kotu',
    'モールFUTURE/PAST',
    'SOFT://SOUNDS',
    'PΣRMANΣNT//ZΣIMP',
    'ANIMAL // MOTHER',
    'F:\\PORT_RICHEY',
    'Action/Adventure',
    'ＤＯＮＴ/ BＥ/ 正方形',
    'purity://filter',
    'HUNTR/X',
];

/** Rejoins names which were split at their slashes, such as ['AC', 'DC'] */
function joinUnsplittableNames(possiblySplitMetadata) {
    const unsplittableLower = new Set(UNSPLITTABLE_METADATA.map((x) => x.toLowerCase()));
    const joinedMetadata = [];

    let start = 0;
    while (start < possiblySplitMetadata.length) {
        // Prefer the longest match. A value which isn't part of an unsplittable value stays as it is.
        let end = possiblySplitMetadata.length;
        while (end > start + 1 && !unsplittableLower.has(possiblySplitMetadata.slice(start, end).join('/').toLowerCase())) {
            end--;
        }

        joinedMetadata.push(possiblySplitMetadata.slice(start, end).join('/'));
        start = end;
    }

    return joinedMetadata;
}

/** Splits an ID3v2.2 or ID3v2.3 text at its slashes, except those which are part of an unsplittable name */
function splitNames(text) {
    const lower = text.toLowerCase();
    // Longest first, so that "Jizzy Pearl's Love/Hate" wins over "Love/Hate"
    const known = [...UNSPLITTABLE_METADATA].sort((a, b) => b.length - a.length).map((name) => name.toLowerCase());
    const names = [];

    let start = 0;
    while (start < text.length) {
        const match = known.find((name) => lower.startsWith(name, start) && (text[start + name.length] ?? '/') === '/');
        const slash = text.indexOf('/', start);
        const end = match ? start + match.length : slash === -1 ? text.length : slash;
        const name = text.slice(start, end).trim();
        if (name) {
            names.push(name);
        }
        start = end + 1;
    }

    return names;
}

exports.UNSPLITTABLE_METADATA = UNSPLITTABLE_METADATA;
exports.joinUnsplittableNames = joinUnsplittableNames;
exports.splitNames = splitNames;
