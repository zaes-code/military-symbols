import {formatNumericSidc} from '@zaes/sidc';
import {renderSymbol} from '@zaes/military-symbols';
import {use2525D} from '@zaes/military-symbols/2525d';

/** A 20-position 2525D code (version 10). */
const d = (fields: Parameters<typeof formatNumericSidc>[0]) => formatNumericSidc({version: '10', ...fields}).slice(0, 20);

describe('2525D', () => {
    it('draws a 2525D code with 2525E drawings, and says so, until 2525D is loaded', async () => {
        vi.resetModules();
        const fresh = await import('@zaes/military-symbols');
        const r = fresh.renderSymbol(d({standardIdentity: '3', symbolSet: '10', entityCode: '121100'}));
        expect(r.problems.some((p) => p.includes('use2525D()'))).toBe(true);
        expect(r.width).toBeGreaterThan(0);
    });

    it('draws 2525D codes with 2525D drawings once loaded', () => {
        use2525D();
        const infantry = renderSymbol(d({standardIdentity: '3', symbolSet: '10', entityCode: '121100'}));
        expect(infantry.problems).toEqual([]);
        // Land equipment has a frame of its own in 2525D, keyed by set.
        expect(renderSymbol(d({standardIdentity: '6', symbolSet: '15', entityCode: '120101'})).problems).toEqual([]);
    });

    it('frames the 2525D signals-intelligence sets by their dimension', () => {
        use2525D();
        for (const set of ['50', '51', '52', '53', '54']) {
            const r = renderSymbol(d({standardIdentity: '6', symbolSet: set, entityCode: '110100'}));
            expect(r.problems, set).toEqual([]);
            expect(r.svg, set).toContain('rgb(255,128,128)');
        }
    });

    it('draws headquarters, echelons and status in 2525D as in 2525E', () => {
        use2525D();
        const hq = renderSymbol(d({standardIdentity: '3', symbolSet: '10', hqTfDummy: '6', amplifyingDescriptor: '16', status: '1', entityCode: '121100'}));
        expect(hq.problems).toEqual([]);
        expect(hq.anchor.y).toBeGreaterThan(hq.octagon.y + hq.octagon.height);
        // A planned frame's dashes are filled shapes along the outline.
        expect(hq.svg).toContain('data-frame-line');
    });

    it('draws every echelon of Table D-III over every frame family, Company and Command included', () => {
        use2525D();
        // Version 12 (APP-6(D)(2)) draws with 2525D's drawings, and takes them too (APP-6(E) Table A-8 gives 15 and 26 to every identity).
        for (const version of ['10', '11', '12'])
            for (const standardIdentity of ['0', '1', '3', '4', '6'])
                for (const amplifyingDescriptor of ['11', '12', '13', '14', '15', '16', '17', '18', '21', '22', '23', '24', '25', '26'])
                    expect(renderSymbol(formatNumericSidc({version, standardIdentity, symbolSet: '10', amplifyingDescriptor, entityCode: '121100'})).problems, `v${version} ${standardIdentity} ${amplifyingDescriptor}`).toEqual([]);
    });

    it('gives a 2525D or APP-6(D) code naming an APP-6(E) entity the same answer with and without 2525D drawings: drawn where 2525D defines it, else invalid', async () => {
        // 2525D defines 13 of APP-6(E)'s additions; the others (60 111100 SOC, 27 120101 Police...) it does not.
        const definedByD = ['05110600', '10130301', '10140104', '10161900', '10162200', '20111901', '20111902', '20120801', '20120802', '40110103', '40110105', '40131100', '60120100'];
        const notByD = ['01120700', '10110501', '10165800', '15112100', '27120101', '27120102', '27120103', '40180300', '60111100', '64170100'];
        const outcome = (r: {invalid?: boolean; problems: readonly string[]}) => (r.invalid ? 'invalid' : r.problems.filter((p) => !p.includes('use2525D()')).join('; ') || 'drawn');
        vi.resetModules();
        const fresh = await import('@zaes/military-symbols');
        const without = (version: string, key: string) => outcome(fresh.renderSymbol(formatNumericSidc({version, standardIdentity: '3', symbolSet: key.slice(0, 2), entityCode: key.slice(2)})));
        expect(fresh.renderSymbol(formatNumericSidc({version: '11', standardIdentity: '3', symbolSet: '60', entityCode: '111100'})).problems).toContain('entity 111100 is not in symbol set 60');
        const before = Object.fromEntries(['10', '11', '12'].flatMap((v) => [...definedByD, ...notByD].map((k) => [`${v}:${k}`, without(v, k)])));
        use2525D();
        const withD = (version: string, key: string) => outcome(renderSymbol(formatNumericSidc({version, standardIdentity: '3', symbolSet: key.slice(0, 2), entityCode: key.slice(2)})));
        for (const version of ['10', '11', '12']) {
            for (const key of definedByD) {
                expect(before[`${version}:${key}`], `${key} v${version}, 2525E drawings`).toBe('drawn');
                expect(withD(version, key), `${key} v${version}, 2525D drawings`).toBe('drawn');
            }
            for (const key of notByD) {
                expect(before[`${version}:${key}`], `${key} v${version}, 2525E drawings`).toBe('invalid');
                expect(withD(version, key), `${key} v${version}, 2525D drawings`).toBe('invalid');
            }
        }
    });

    it('draws the five codes 2525D defines and 2525E does not for 2525D and APP-6(D) codes; 2525E codes draw them invalid', () => {
        use2525D();
        const five = ['20111901', '20111902', '20120801', '20120802', '60120100'];
        const draw = (version: string, key: string) => renderSymbol(formatNumericSidc({version, standardIdentity: '3', symbolSet: key.slice(0, 2), entityCode: key.slice(2)}));
        for (const key of five) {
            for (const version of ['10', '11', '12']) {
                const r = draw(version, key);
                expect(r.invalid, `${key} v${version}`).toBeUndefined();
                expect(r.problems, `${key} v${version}`).toEqual([]);
            }
            for (const version of ['13', '15']) expect(draw(version, key).invalid, `${key} v${version}`).toBe(true);
            expect(draw('16', key).invalid, `${key} v16`).toBeUndefined();
        }
        // 2525D's APT (2525D Appendix K); APP-6(E)'s Criminal for an APP-6(E) code.
        expect(draw('11', '60120100').svg).toContain('>APT</text>');
        expect(draw('15', '60120100').svg).not.toContain('>APT</text>');
        expect(draw('16', '60120100').svg).not.toContain('>APT</text>');
        expect(draw('16', '60120100').svg).toContain('<circle');
        // Drawn with 2525E's drawings (the standard option), a 2525D code keeps them too.
        expect(renderSymbol(formatNumericSidc({version: '11', standardIdentity: '3', symbolSet: '60', entityCode: '120100'}), {standard: '2525E'}).svg).toContain('>APT</text>');
    });

    it('draws a 2525E code with 2525E drawings even with 2525D loaded, and either on request', () => {
        use2525D();
        const e = formatNumericSidc({standardIdentity: '3', symbolSet: '15', entityCode: '120101'});
        expect(renderSymbol(e).svg).not.toEqual(renderSymbol(e, {standard: '2525D'}).svg);
    });
});
