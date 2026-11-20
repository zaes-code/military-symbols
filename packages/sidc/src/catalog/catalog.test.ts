import {describeSidc, getEntity, getSectorModifier, listEntities, listSectorModifiers} from '@zaes/sidc/catalog';
import {SYMBOL_SETS} from '@zaes/sidc';

// Counts read from MIL-STD-2525E Change 1, Appendix A. A change here is a change in the standard's
// reading: check it against the PDF and the reading report before updating a number.
const PER_SET: Record<string, number> = {
    '01': 54, '02': 2, '05': 36, '06': 2, '10': 194, '11': 12, '15': 197, '20': 130, '25': 602,
    '27': 44, '30': 95, '35': 21, '36': 65, '40': 147, '45': 204, '46': 206, '47': 1, '50': 5, '60': 40,
};

describe('the 2525E Change 1 catalog', () => {
    it('holds every entity of Appendix A, per symbol set', () => {
        const counts: Record<string, number> = {};
        for (const e of listEntities()) counts[e.symbolSet] = (counts[e.symbolSet] ?? 0) + 1;
        expect(counts).toEqual(PER_SET);
        expect(listEntities()).toHaveLength(2057);
    });

    it('covers only the symbol sets Table A-IV defines', () => {
        const sets = new Set(SYMBOL_SETS.map((s) => s.value));
        for (const e of listEntities()) expect(sets.has(e.symbolSet)).toBe(true);
    });

    it('has a unique, six-digit code and a name for every entity, under a parent that exists', () => {
        const seen = new Set<string>();
        for (const e of listEntities()) {
            const key = `${e.symbolSet}:${e.code}`;
            expect(seen.has(key)).toBe(false);
            seen.add(key);
            expect(e.code).toMatch(/^\d{6}$/);
            expect(e.name.trim()).not.toBe('');
            if (e.code.endsWith('00') && e.code.slice(2, 4) === '00') continue;
            expect(getEntity(e.symbolSet, e.code.slice(0, 2) + '0000'), `${key}'s entity`).toBeDefined();
        }
    });

    it('gives every framed symbol an icon type and every drawn control measure a draw rule', () => {
        for (const e of listEntities({kind: 'icon'})) {
            const noPlate = ['10:121304', '15:240000', '15:250000', '60:170100']; // the standard has no plate for these
            if (!noPlate.includes(`${e.symbolSet}:${e.code}`)) expect(e.iconType, `${e.symbolSet}:${e.code}`).toBeDefined();
        }
        for (const e of [...listEntities({kind: 'point'}), ...listEntities({kind: 'multipoint'})]) {
            if (`${e.symbolSet}:${e.code}` === '25:110100') continue; // Boundary: described in L.5.5.2, no entry of its own
            expect(e.drawRule, `${e.symbolSet}:${e.code}`).toBeDefined();
        }
    });

    it('sorts set 25 by draw rule: one anchor at a fixed size is a point, everything else multipoint', () => {
        const points = listEntities({symbolSet: '25', kind: 'point'});
        // 258 single-anchor rules, less two parents the standard reserves for the hierarchy although
        // their templates show a rule (180000 Airspace Control Points, 281900 Tetrahedrons…).
        expect(points).toHaveLength(256);
        for (const e of points) expect(e.drawRule).toMatch(/^(Point(1|2|4|5|6|7|15|16)|Area22)$/);
        // The point graphics tactical-graphics also draws.
        for (const code of ['340900', '341400', '341600', '342800', '344300', '131900', '200500', '270701', '170800']) {
            expect(getEntity('25', code)?.kind, code).toBe('point');
        }
        // "Point" in Appendix A but three anchors (Point12), or a line by its rule.
        for (const code of ['340300', '340400', '270601', '340200', '280100']) expect(getEntity('25', code)?.kind, code).toBe('multipoint');
        // One anchor but sized in map units.
        expect(getEntity('25', '200600')?.drawRule).toBe('Point17');
        expect(getEntity('25', '200600')?.kind).toBe('multipoint');
    });

    it('reads names with their hierarchy', () => {
        expect(getEntity('15', '110201')).toMatchObject({name: 'Light', path: ['Weapon/Weapon System', 'Machine Gun', 'Light'], iconType: 'Main'});
        expect(getEntity('10', '121100')?.path).toEqual(['Movement and Maneuver', 'Infantry']);
        expect(getEntity('36', '190000')?.name).toBe('Non-Mine Mine–Like Object (NMLO), General');
    });

    it('marks what the standard reserves for the hierarchy as drawing nothing', () => {
        expect(getEntity('47', '110000')).toMatchObject({kind: 'hierarchy'}); // Table M-IV
        expect(getEntity('25', '180000')?.kind).toBe('hierarchy'); // reserved, though its template shows Point2
        expect(getEntity('01', '110000')?.kind).toBe('hierarchy');
    });

    it('keeps a drawn control measure that has no entry of its own (Boundary, L.5.5.2)', () => {
        expect(getEntity('25', '110100')).toMatchObject({kind: 'multipoint', tableGeometry: 'Line'});
        expect(getEntity('25', '110000')?.kind).toBe('hierarchy');
    });

    it('reads sector modifiers, including the common tables and lettered codes', () => {
        expect(getSectorModifier('01', 2, '04')?.name).toBe('Boom–Only');
        expect(getSectorModifier('10', 1, 'A1')?.name).toBe('Electric Generation');
        expect(getSectorModifier('10', 1, '00', '1')?.name).toMatch(/^Unmanned Aircraft \(UA\)\/ ?Unmanned Aerial Vehicle/);
        expect(listSectorModifiers('common', 1).length).toBeGreaterThan(70);
    });

    it('describes a whole code', () => {
        const d = describeSidc('150310000011020000000000000000');
        expect(d.entity?.path).toEqual(['Command and Control', 'Civil Affairs']);
        expect(describeSidc('150310000099990000000000000000').problems).toEqual(['entity 999900 is not in symbol set 10']);
    });
});

describe('the entities APP-6(E) adds', () => {
    // Read from APP-6(E) Version 2's icon tables (scripts/catalog/extract-app6e.py): the entries 2525E
    // Change 1 lacks. A change here is a change in the reading.
    const app6e = (set: string, code: string) => getEntity(set, code, 'APP-6E');

    it('finds them for an APP-6(E) code only', () => {
        expect(getEntity('64', '170100')).toBeUndefined();
        expect(getEntity('64', '170100', '2525E')).toBeUndefined();
        expect(app6e('64', '170100')).toMatchObject({name: 'Server', kind: 'icon', iconType: 'Main', standard: 'APP-6E', path: ['End Point', 'Server']});
        expect(app6e('27', '120102')?.name).toBe('Non-Governmental Organization Member or Non-Governmental Organization (NGO)');
        // 2525E's own entities are 2525E's, for any code.
        expect(app6e('10', '121100')).toEqual(getEntity('10', '121100'));
        expect(app6e('10', '121100')?.standard).toBeUndefined();
    });

    it('reads 59: 53 icons, 4 headings and the 2 cyberspace paths, which are lines', () => {
        const codes = ['01:120700', '05:110600', '10:110501', '10:130301', '10:140104', '10:161900', '10:162200', '10:165800', '15:112100', '20:111901', '20:111902', '20:120801', '20:120802', '25:380000', '25:380100', '25:380200', '27:120000', '27:120100', '27:120101', '27:120102', '27:120103', '40:110103', '40:110105', '40:131100', '40:180300', '60:111100', '60:120100', '64:130000', '64:130100', '64:130200', '64:140000', '64:140100', '64:140300', '64:140400', '64:140500', '64:140600', '64:150000', '64:150100', '64:150200', '64:160000', '64:160100', '64:160200', '64:170000', '64:170100', '64:170200', '64:170300', '64:170301', '64:170302', '64:170303', '64:170304', '64:170305', '64:170306', '64:170307', '64:170400', '64:170500', '64:170600', '64:170700', '64:170800', '64:180000'];
        expect(codes).toHaveLength(59);
        const kinds: Record<string, number> = {};
        for (const c of codes) {
            const e = app6e(...(c.split(':') as [string, string]));
            expect(e?.standard, c).toBe('APP-6E');
            kinds[e!.kind] = (kinds[e!.kind] ?? 0) + 1;
        }
        expect(kinds).toEqual({icon: 53, hierarchy: 4, multipoint: 2});
        expect([app6e('25', '380100')?.kind, app6e('25', '380200')?.kind]).toEqual(['multipoint', 'multipoint']);
    });

    it('describes an APP-6(E) code by them', () => {
        expect(describeSidc('160364000017010000000000000000').entity?.name).toBe('Server');
        expect(describeSidc('150360000012010000000000000000').problems).toEqual(['entity 120100 is not in symbol set 60']);
    });
});

describe('the APP-6(E) additions 2525D also defines', () => {
    it('finds them for a 2525D or APP-6(D) code, and no others', () => {
        expect(getEntity('60', '120100', '2525D')?.standard).toBe('APP-6E');
        expect(getEntity('05', '110600', 'APP-6D')).toBeDefined();
        expect(getEntity('60', '111100', '2525D')).toBeUndefined();
        expect(getEntity('64', '170100', '2525D')).toBeUndefined();
        expect(getEntity('60', '120100', '2525E')).toBeUndefined();
    });

    it("names them as 2525D does for a 2525D or APP-6(D) code, and as APP-6(E) does for an APP-6(E) code", () => {
        // MIL-STD-2525D (2014) Appendix K, PDF p.817: 60 120100 is ADVANCED PERSISTENT THREAT (APT); APP-6(E) Criminal.
        const apt = getEntity('60', '120100', '2525D');
        expect(apt?.name).toBe('Advanced Persistent Threat (APT)');
        expect(apt?.path.at(-1)).toBe('Advanced Persistent Threat (APT)');
        expect(getEntity('60', '120100', 'APP-6D')?.name).toBe('Advanced Persistent Threat (APT)');
        expect(describeSidc('110360000012010000000000000000').entity?.name).toBe('Advanced Persistent Threat (APT)');
        expect(describeSidc('120360000012010000000000000000').entity?.name).toBe('Advanced Persistent Threat (APT)');
        expect(describeSidc('100360000012010000000000000000').entity?.name).toBe('Advanced Persistent Threat (APT)');
        expect(getEntity('60', '120100', 'APP-6E')?.name).toBe('Criminal');
        expect(describeSidc('160360000012010000000000000000').entity?.name).toBe('Criminal');
        // 2525D's own spelling and names for the others (pp.199, 202, 301).
        expect(getEntity('10', '130301', '2525D')?.name).toBe('Self-Propelled');
        expect(getEntity('10', '140104', '2525D')?.name).toBe('Reconnaissance Armored');
        expect(getEntity('20', '120801', '2525D')?.name).toBe('Military Armory');
        expect(getEntity('10', '140104', 'APP-6E')?.name).toBe('Reconnaissance Armoured');
        expect(getEntity('20', '120801', 'APP-6E')?.name).toBe('Military Armoury');
        expect(getEntity('05', '110600', '2525D')?.name).toBe('Satellite, General');
        expect(getEntity('40', '131100', '2525D')?.name).toBe('Raid on House');
    });

    it("gives 2525D's whole path for a 2525D or APP-6(D) code, from each entry's Entity line", () => {
        // MIL-STD-2525D (2014) PDF p.817: "Entity: INFECTION" over ADVANCED PERSISTENT THREAT (APT).
        expect(getEntity('60', '120100', '2525D')?.path).toEqual(['Infection', 'Advanced Persistent Threat (APT)']);
        expect(getEntity('60', '120100', 'APP-6D')?.path).toEqual(['Infection', 'Advanced Persistent Threat (APT)']);
        expect(describeSidc('110360000012010000000000000000').entity?.path).toEqual(['Infection', 'Advanced Persistent Threat (APT)']);
        // p.289 "INSTALLATION/TENTED CAMP", p.301 "INFRASTRUCTURE/MILITARY INFRASTRUCTURE", p.199 "FIRES/FIELD ARTILLERY".
        expect(getEntity('20', '111901', '2525D')?.path).toEqual(['Installation', 'Tented Camp', 'Displaced Persons/Refugee/Evacuees Camp']);
        expect(getEntity('20', '111902', '2525D')?.path).toEqual(['Installation', 'Tented Camp', 'Training Camp']);
        expect(getEntity('20', '120801', '2525D')?.path).toEqual(['Infrastructure', 'Military Infrastructure', 'Military Armory']);
        expect(getEntity('20', '120802', '2525D')?.path).toEqual(['Infrastructure', 'Military Infrastructure', 'Military Base']);
        expect(getEntity('10', '130301', '2525D')?.path).toEqual(['Fires', 'Field Artillery', 'Self-Propelled']);
        expect(getEntity('40', '110103', '2525D')?.path).toEqual(['Incident', 'Criminal Activity Incident', 'Attempted Criminal Activity']);
        // APP-6(E) codes keep APP-6(E)'s path.
        const app6e = getEntity('60', '120100', 'APP-6E');
        expect(app6e?.path.at(-1)).toBe('Criminal');
        expect(app6e?.path).not.toContain('Infection');
    });
});
