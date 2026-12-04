import {formatNumericSidc} from '@zaes/sidc';
import {listEntities} from '@zaes/sidc/catalog';
import {amplifierFields, renderSymbol, validateAmplifier, type AmplifierField} from '@zaes/military-symbols';
import {use2525D} from '@zaes/military-symbols/2525d';
import {use2525C, ICONS_2525C, POINTS_2525C} from '@zaes/military-symbols/2525c';
import {POINT_TEMPLATES_2525E} from './parts/pointTemplates2525e.js';

/**
 * What an editor asks for must reach the symbol. For every symbol of every standard: each field
 * `amplifierFields` offers is drawn when given (each with its own value, all at once, so one field
 * cannot stand in for another), nothing given is reported, and a field it does not offer is reported
 * rather than silently dropped.
 */

beforeAll(() => {
    use2525D();
    use2525C();
});

/** Valid examples of Table VI's formats, each distinct. */
const EXAMPLES: Readonly<Record<string, string>> = {
    C: '7 BEDS',
    P: '3:1234',
    W: '141200ZNOV2026',
    W1: '151200ZNOV2026',
    X: 'FL280',
    Z: '45 KTS',
    AE: '30',
    AO: 'R:ENG-GN',
    AP: 'AB1234',
    AP1: '01',
};

/** A value that is this field's alone and valid for it: its first listed value, a format example, or its own letters. */
function token(f: AmplifierField): string {
    if (f.values?.length) return f.field === 'AS' ? 'USA' : f.values[0].value;
    if (EXAMPLES[f.field]) return EXAMPLES[f.field];
    return f.maxLength ? f.field.slice(0, f.maxLength) : f.field;
}

/** The texts a drawing writes, each padded so a value can be found as whole words. */
function texts(svg: string): string[] {
    return [...svg.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((m) => ` ${m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<')} `);
}

/** Every icon and point of 2525E, in a friend and a hostile identity; and as 2525D draws them. */
const numeric: string[] = [];
for (const e of listEntities()) {
    if (e.kind !== 'icon' && e.kind !== 'point') continue;
    for (const standardIdentity of ['3', '6']) {
        numeric.push(formatNumericSidc({version: '13', standardIdentity, symbolSet: e.symbolSet, entityCode: e.code}));
        numeric.push(formatNumericSidc({version: '11', standardIdentity, symbolSet: e.symbolSet, entityCode: e.code}));
    }
}
const letters = [...Object.keys(ICONS_2525C), ...Object.keys(POINTS_2525C)].filter((k) => !k.startsWith('=')).map((k) => `${k[0]}F${k[1]}P${k.slice(2)}-----`);

function check(code: string): string[] {
    const failures: string[] = [];
    const offered = amplifierFields(code);
    if (!renderSymbol(code).svg.includes('<path') && !offered.length) return failures; // nothing drawn at all
    const text = offered.filter((f) => f.kind === 'text');
    const amplifiers: Record<string, string> = Object.fromEntries(text.map((f) => [f.field, token(f)]));
    const r = renderSymbol(code, {amplifiers});
    const drawn = texts(r.svg);
    // AP1 is written after AP, as one: AB1234-01 (Table VI).
    const written = (f: AmplifierField) => (f.field === 'AP' && amplifiers.AP1 ? `${token(f)}-${amplifiers.AP1}` : f.field === 'AP1' ? `${amplifiers.AP}-${token(f)}` : token(f));
    for (const f of text) if (!drawn.some((t) => t.includes(` ${written(f)} `))) failures.push(`${code}: offers ${f.field} but does not draw it`);
    const unplaced = r.problems.filter((p) => /has no place for|longer than Table VI|^field /.test(p));
    if (unplaced.length) failures.push(`${code}: ${unplaced.join('; ')}`);
    // A point does not offer a letter its own drawing writes: that is the symbol's text, not a field.
    // (A field outside the drawing may share a letter with it: Chemical Event's C above, TACAN's T.)
    const template = /^\d/.test(code) ? POINT_TEMPLATES_2525E[code.slice(10, 16)] : undefined;
    if (template && code.slice(4, 6) === '25') {
        const own = new Set(texts(renderSymbol(code).svg).flatMap((t) => t.trim().split(' ')));
        const inside = (x: number, y: number) => x > 0.05 && x < 0.95 && y > 0.05 && y < 0.95;
        for (const [field, x, y] of template.fields) if (field.length === 1 && own.has(field) && inside(x, y)) failures.push(`${code}: offers ${field}, a letter its drawing writes itself`);
    }
    // Q and AJ, where offered, change the drawing.
    const plain = renderSymbol(code).svg;
    if (offered.some((f) => f.field === 'Q') && renderSymbol(code, {amplifiers: {Q: 45}}).svg === plain) failures.push(`${code}: offers Q but draws no arrow`);
    if (offered.some((f) => f.field === 'AJ') && renderSymbol(code, {amplifiers: {AJ: {direction: 45, length: 30}}}).svg === plain) failures.push(`${code}: offers AJ but draws no leader`);
    // A field not offered is reported, not dropped in silence.
    const missing = ['T1', 'W1', 'F', 'M', 'C', 'Q'].find((f) => !offered.some((o) => o.field === f));
    if (missing) {
        const given = missing === 'Q' ? {Q: 90} : {[missing]: missing === 'F' ? '+' : 'Z'};
        const p = renderSymbol(code, {amplifiers: given}).problems;
        if (!p.some((m) => m.includes('has no place for') && m.includes(missing))) failures.push(`${code}: drops ${missing} without a word`);
    }
    return failures;
}

describe('amplifierFields: what is offered is drawn, and nothing is dropped in silence', () => {
    it('for every 2525E and 2525D icon and point', () => {
        const failures = numeric.flatMap(check);
        expect(failures.slice(0, 20)).toEqual([]);
    });

    it('for every 2525C letter code', () => {
        const failures = letters.flatMap(check);
        expect(failures.slice(0, 20)).toEqual([]);
    });

    it("lists a land unit's fields as Figure E-3 does, with Table VI's lengths, and no point fields", () => {
        const fields = amplifierFields('130310000012110000000000000000');
        const names = fields.map((f) => f.field);
        expect(names).toEqual(expect.arrayContaining(['W', 'X', 'Y', 'V', 'AD', 'AE', 'C', 'T', 'Z', 'F', 'AS', 'G', 'AQ', 'H', 'AF', 'M', 'J', 'K', 'L', 'P', 'Q', 'AA', 'AO']));
        // Table VI: "Land units and equipment use the Direction of Movement and Speed amplifiers" (no AJ).
        expect(names).not.toContain('AJ');
        expect(names).not.toContain('T1');
        expect(names).not.toContain('W1');
        expect(fields.find((f) => f.field === 'F')?.maxLength).toBe(1);
        expect(fields.filter((f) => f.kind === 'map').map((f) => f.field)).toEqual(['AH', 'AI', 'AK']);
    });

    it('says when a land unit is given fields it has no place for (T1, W1)', () => {
        const r = renderSymbol('130310000012110000000000000000', {amplifiers: {T: '2BCT', T1: '58', W1: '258'}});
        expect(r.problems).toEqual(["this symbol's placement figure (Figure E-3, land unit) has no place for T1, W1: not drawn"]);
    });
});

describe('Table VI values and formats', () => {
    it('offers the lists Table VI gives, and the GENC countries for AS', () => {
        const byField = Object.fromEntries(amplifierFields('130310000012110000000000000000').map((f) => [f.field, f]));
        expect(byField.F.values?.map((v) => v.value)).toEqual(['+', '-', '±']);
        expect(byField.K.values?.map((v) => v.value)).toEqual(['FO', 'SO', 'MO', 'NO', 'UNK']);
        expect(byField.J.values).toHaveLength(36);
        expect(byField.AS.values?.some((v) => v.value === 'USA')).toBe(true);
        expect(byField.W.format).toMatch(/DDHHMM/);
    });

    it('accepts what Table VI allows and says why it refuses the rest', () => {
        expect(validateAmplifier('W', '141200ZNOV2026')).toBeUndefined();
        expect(validateAmplifier('W', '14120030ZNOV2026')).toBeUndefined();
        expect(validateAmplifier('W', 'O/O')).toBeUndefined();
        // 5.3.7.15.3: remote, both or local (no letter); stages of two or three characters; a weapon or a count.
        for (const ok of ['R:ENG-GN', 'B:MLT-02', ':CF-M', 'ASN-CM', 'R:M<T-A']) expect(validateAmplifier('AO', ok)).toBeUndefined();
        for (const bad of ['T:ENG-01', 'R:ENGA-GN', 'R:ENG']) expect(validateAmplifier('AO', bad)).toMatch(/A:BBB-CC/);
        expect(validateAmplifier('W', '1')).toMatch(/DDHHMM/);
        expect(validateAmplifier('F', '34')).toMatch(/one of \+, -, ±/);
        expect(validateAmplifier('J', 'B2')).toBeUndefined();
        expect(validateAmplifier('J', 'G7')).toMatch(/one of/);
        expect(validateAmplifier('X', '9000FTAMSL')).toBeUndefined();
        expect(validateAmplifier('X', 'FL280')).toBeUndefined();
        expect(validateAmplifier('X', 'HIGH')).toMatch(/flight level/);
        expect(validateAmplifier('Z', '45 KTS')).toBeUndefined();
        expect(validateAmplifier('Z', '45')).toMatch(/KTS/);
        expect(validateAmplifier('P', '3:1234')).toBeUndefined();
        expect(validateAmplifier('P', '3:1289')).toMatch(/octal/);
        expect(validateAmplifier('T', 'anything at all')).toBeUndefined();
        expect(validateAmplifier('AS', 'USA')).toBeUndefined();
        expect(validateAmplifier('AS', 'XXX')).toMatch(/GENC/);
    });

    it('reports a value Table VI does not allow, and draws it anyway', () => {
        const r = renderSymbol('130310000012110000000000000000', {amplifiers: {W: '1', AS: 'XXX', K: 'FO'}});
        expect(r.problems).toEqual(expect.arrayContaining([expect.stringMatching(/^field W "1"/), 'field AS "XXX": AS (Country) is a GENC three-letter country code']));
        expect(r.problems.some((p) => p.startsWith('field K'))).toBe(false);
        expect(r.svg).toContain('>1<');
    });
});

describe('values judged as drawn', () => {
    it('reports no bad format for lower case drawn upper case, and still does when the case is kept', () => {
        const land = '10031000001211000000';
        const problems = (keepTextCase: boolean) => renderSymbol(land, {amplifiers: {W: '141200znov2026', AS: 'usa'}, keepTextCase}).problems.join(' | ');
        expect(problems(false)).not.toMatch(/field (W|AS) /);
        expect(problems(true)).toMatch(/field W /);
    });

    it('takes a target number extension of two or three digits', () => {
        expect(validateAmplifier('AP1', '01')).toBeUndefined();
        expect(validateAmplifier('AP1', '123')).toBeUndefined();
        expect(validateAmplifier('AP1', '1234')).toBeDefined();
    });
});
