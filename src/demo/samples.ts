import type {Amplifiers} from '@zaes/military-symbols';
import type {MilitaryProperties} from '@zaes/military-symbols/map';
import {formatNumericSidc, type NumericSidcFields} from '@zaes/sidc';
import type {Feature, Point} from 'geojson';

/**
 * A few symbols around the National Training Center: the sample page's, and the example pages'. Each
 * carries every amplifier that means something for it, with values in Table VI's formats: no speed on
 * what stands still, no IFF on an installation or a civilian, no country on a hostile or suspect
 * track, the engagement bar only where Table VI gives it (sets 01, 05, 10, 30, 35), the speed
 * leader only on air and sea tracks (land units use the direction of movement), and no AA (a special C2 headquarters' name, written
 * inside the frame over the icon).
 */
export function sampleFeatures(): Feature<Point, {military: MilitaryProperties}>[] {
    const out: Feature<Point, {military: MilitaryProperties}>[] = [];
    const at = (lon: number, lat: number) => ({type: 'Point' as const, coordinates: [lon, lat]});
    const add = (lon: number, lat: number, f: NumericSidcFields, amplifiers?: Amplifiers, direction?: number) =>
        out.push({type: 'Feature', geometry: at(lon, lat), properties: {military: {name: formatNumericSidc(f), ...(amplifiers ? {amplifiers} : {}), ...(direction !== undefined ? {direction} : {})}}});

    // 2nd Brigade Combat Team's headquarters, set up in its tactical operations center.
    add(-116.68, 35.27, {standardIdentity: '3', symbolSet: '10', hqTfDummy: '2', amplifyingDescriptor: '18', entityCode: '121102', country: '840'}, {
        W: '110600ZNOV2026', X: '2300FTAMSL', Y: '11SNV3550025800', V: 'M2A3 BRADLEY', AD: 'CENOT', AE: '45',
        C: '4200 PAX', T: '2BCT', F: '+', AS: 'USA', G: 'TOC AT HILL 760', AQ: 'BG', H: 'OPORD 26-11',
        AF: 'IRON BDE', M: '1AD', J: 'A1', K: 'FO', L: '!', P: '3:2201',
    });
    // A mechanized battalion, the main effort, moving east.
    add(-116.59, 35.31, {standardIdentity: '3', symbolSet: '10', amplifyingDescriptor: '16', entityCode: '121102'}, {
        W: '111100ZNOV2026', X: '2500FTAMSL', Y: '11SNV4100029100', V: 'M2A3 BRADLEY', AD: 'CENOT', AE: '30',
        C: '58 VEH', T: '1-35AR', Z: '25 KPH', F: '+', AS: 'USA', G: 'MAIN EFFORT', AQ: 'BG', H: 'ATK TO OBJ IRON',
        AF: 'BANDIT', M: '2BCT 1AD', J: 'A2', K: 'FO', L: '!', P: '3:2215',
    }, 70);
    // A tank company in a blocking position.
    add(-116.58, 35.25, {standardIdentity: '3', symbolSet: '15', amplifyingDescriptor: '33', entityCode: '120101'}, {
        W: '111130ZNOV2026', X: '2450FTAMSL', Y: '11SNV4450024600', V: 'M1A2 SEPV3', AD: 'CENOT', AE: '20',
        C: '14', T: 'A CO 1-35AR', AS: 'USA', G: 'BLOCK PSN 2', AQ: 'BG', H: 'FUEL 80 PCT', AF: 'ABRAMS',
        J: 'A1', K: 'FO', L: '!', P: '3:2216',
    });
    // The opposing force's motorized rifle battalion, attacking west; air is assigned against it.
    add(-116.5, 35.33, {standardIdentity: '6', symbolSet: '10', amplifyingDescriptor: '15', entityCode: '121102'}, {
        W: '111045ZNOV2026', X: '2800FTAMSL', Y: '11SNV5300032500', V: 'BMP-2', AD: 'ELNOT', AE: '25',
        C: '31 BMP', T: '2 MRB OPFOR', Z: '20 KPH', F: '-', G: 'FWD DETACHMENT', AQ: 'BG', H: 'ATK EAST TO WEST',
        AF: 'MRB', M: '11 OPFOR BDE', J: 'B2', K: 'MO', L: '!', P: '3:7301', AO: 'R:ASN-A',
    }, 250);
    // A damaged hostile tank on a line of bearing (AH), 4 km at 80 degrees, 6 degrees either side.
    add(-116.46, 35.28, {standardIdentity: '6', symbolSet: '15', status: '3', entityCode: '120101'}, {
        W: '110950ZNOV2026', X: '2700FTAMSL', Y: '11SNV5800028100', V: 'T-80U', AD: 'ELNOT', AE: '10',
        C: '1', T: 'TGT 7', G: 'DMG BY 1-35AR', AQ: 'BG', H: 'SPOTREP 0952Z', AF: 'T-80', J: 'C3', K: 'MO',
        L: '!', P: '3:7310', AH: {shape: 'bearing', bearing: 80, range: 4000, error: 6},
    });
    // A suspect bomber: its area of uncertainty (AH), its dead reckoning trailer from the last report
    // (AI), and a friendly fighter paired with it (AK).
    add(-116.52, 35.22, {standardIdentity: '5', symbolSet: '01', entityCode: '110103'}, {
        W: '111412ZNOV2026', AR: 'SIG', AD: 'ELNOT', T: 'TN:2201', Y: '11SNV5000020000', V: 'TU-22M3', AF: 'BACKFIRE',
        P: '3:6631', X: 'FL250', Z: '320 KTS', G: 'NO IFF RESPONSE', H: 'HDG 060', J: 'B3', C: '2',
        AJ: {direction: 60, length: 40},
        AH: {shape: 'ellipse', semiMajor: 2200, semiMinor: 1200, orientation: 60},
        AI: {shape: 'line', from: [-116.58, 35.17]},
    }, 60);
    // An id of its own, so the fighter's pairing line can name it.
    out[out.length - 1].id = 'sample-bomber';
    add(-116.42, 35.18, {standardIdentity: '3', symbolSet: '01', entityCode: '110104'}, {
        W: '111410ZNOV2026', AR: 'NRT', AD: 'CENOT', AS: 'USA', T: 'VIPER1', Y: '11SNV6500018000', V: 'F-16C',
        AF: 'VIPER', P: '3:4417', X: 'FL280', Z: '450 KTS', G: 'INTERCEPT TN:2201', H: 'FUEL 6200 LB', J: 'A1', C: '2',
        AJ: {direction: 285, length: 40},
        AK: {to: [-116.52, 35.22], target: 'sample-bomber', color: '#0072CE'},
    }, 285);
    // A hostile mission task: Destroy (its template has no fields).
    add(-116.55, 35.36, {standardIdentity: '6', symbolSet: '25', entityCode: '340900'});
    add(-116.65, 35.33, {standardIdentity: '3', symbolSet: '25', entityCode: '130100'}, {
        T: 'AP1', H: 'BRIDGE', H1: 'C70', W: '111200ZNOV2026', W1: '111800ZNOV2026',
    });
    // A depot: an installation, so no speed and no IFF.
    add(-116.6, 35.2, {standardIdentity: '3', symbolSet: '20', entityCode: '110100'}, {
        W: '100000ZNOV2026', X: '2100FTAMSL', Y: '11SNV3800018500', C: '350 STAFF', AE: '60', T: 'DEPOT',
        AS: 'USA', G: 'AVN MAINT', AQ: 'BG', H: 'MRO FACILITY', M: '1AD', J: 'A1', K: 'FO',
    });
    // A civilian: a journalist with the brigade, on foot.
    add(-116.72, 35.22, {standardIdentity: '4', symbolSet: '11', entityCode: '110300'}, {
        W: '111300ZNOV2026', X: '2200FTAMSL', Y: '11SNV4800021000', V: 'JOURNALIST', C: '1', T: 'PRESS 1',
        Z: '5 KPH', AS: 'USA', G: 'EMBEDDED 2BCT', H: 'CREDENTIALED', AF: 'PRESS', J: 'A2',
    }, 30);
    return out;
}

/**
 * The brigade support area: four companies at one location, for the sample page to put in one bracket
 * (MIL-STD-2525E 5.3.13, APP-6(E) Figure 1-11). Each is a symbol of its own, with its own designation.
 */
export function supportAreaFeatures(): Feature<Point, {military: MilitaryProperties}>[] {
    const company = (id: string, entity: string, T: string) => ({
        type: 'Feature' as const,
        id,
        geometry: {type: 'Point' as const, coordinates: [-116.79, 35.25]},
        properties: {military: {name: formatNumericSidc({standardIdentity: '3', symbolSet: '10', amplifyingDescriptor: '15', entityCode: entity}), amplifiers: {T, M: '2BCT 1AD'}}},
    });
    return [
        company('sample-bsa-maint', '161100', 'B CO 2BSB'),
        company('sample-bsa-med', '161300', 'C CO 2BSB'),
        company('sample-bsa-trans', '163600', 'A CO 2BSB'),
        company('sample-bsa-sig', '111000', 'C CO 2BSTB'),
    ];
}
