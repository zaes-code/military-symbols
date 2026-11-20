import type {MilitaryProperties} from '@zaes/military-symbols/map';
import {formatNumericSidc} from '@zaes/sidc';
import type {Feature, Point} from 'geojson';

type Sample = Feature<Point, {military: MilitaryProperties}>;

const at = (lon: number, lat: number) => ({type: 'Point' as const, coordinates: [lon, lat]});
const code = (standardIdentity: string, symbolSet: string, entityCode: string) => formatNumericSidc({version: '15', standardIdentity, symbolSet, entityCode});

/**
 * The house symbols on the sample map, each with every amplifier its placement figure has a place for:
 * a friendly Counter-UAS team paired with a hostile drone team it is tracking, and a mesh radio relay.
 * Left out, each for its reason: AA (a special C2 headquarters' name, written inside the frame over the
 * icon), AO on friendly units (the engagement bar is for targets), AS on the hostile one (no real
 * country to name on an exercise map) and Z (speed) on the relay, which stands still.
 */
export function customSampleFeatures(): Sample[] {
    const drone: [number, number] = [-116.43, 35.36];
    return [
        {
            type: 'Feature',
            id: 'house-drone-team',
            geometry: at(...drone),
            properties: {
                military: {
                    name: code('6', '10', '199900'),
                    direction: 215,
                    amplifiers: {
                        W: '111430ZNOV2026',
                        X: '400FTAGL',
                        Y: '11SNV4520031200',
                        V: 'GROUP 2 UAS',
                        AD: 'ELNOT',
                        AE: '5',
                        C: '6 UAS',
                        T: 'DRN TM 3',
                        Z: '40 KTS',
                        F: '+',
                        G: 'LAUNCH SITE NE',
                        AQ: 'BG',
                        H: 'FPV AND ISR MIX',
                        AF: 'SWARM-3',
                        M: '12 OPFOR RGT',
                        J: 'B2',
                        K: 'SO',
                        L: '!',
                        P: '3:4521',
                        AO: 'R:ENG-GN',
                        AJ: {direction: 215, length: 36},
                        AH: {shape: 'ellipse', semiMajor: 900, semiMinor: 450, orientation: 35},
                        AI: {shape: 'line', from: [-116.39, 35.39]},
                    },
                },
            },
        },
        {
            type: 'Feature',
            geometry: at(-116.71, 35.37),
            properties: {
                military: {
                    name: code('3', '10', '199901'),
                    direction: 95,
                    amplifiers: {
                        W: '111500ZNOV2026',
                        X: '2650FTAMSL',
                        Y: '11SNV3080034100',
                        V: 'M-LIDS',
                        AD: 'CENOT',
                        AE: '10',
                        C: '2 VEH',
                        T: 'CUAS 1-35',
                        Z: '25 KPH',
                        F: '+',
                        AS: 'USA',
                        G: 'COVERS 1-35 AR',
                        AQ: 'BG',
                        H: 'EW AND KINETIC',
                        AF: 'COYOTE',
                        M: '1-35 AR',
                        J: 'A1',
                        K: 'FO',
                        L: '!',
                        P: '3:1207',
                        AJ: {direction: 95, length: 24},
                        AK: {to: drone, target: 'house-drone-team', color: '#0072CE', dotted: true},
                    },
                },
            },
        },
        {
            type: 'Feature',
            geometry: at(-116.71, 35.17),
            properties: {
                military: {
                    name: code('3', '15', '199900'),
                    amplifiers: {
                        W: '110600ZNOV2026',
                        X: '2900FTAMSL',
                        Y: '11SNV3420012500',
                        V: 'MANET RELAY',
                        AD: 'CENOT',
                        AE: '15',
                        C: '3 NODES',
                        T: 'MESH-07',
                        AS: 'USA',
                        G: 'RELAY TO 2BCT',
                        AQ: 'BG',
                        H: 'MESH ACTIVE',
                        AF: 'SILVUS',
                        J: 'A1',
                        K: 'FO',
                        L: '!',
                        P: 'S:A1B2C3',
                    },
                },
            },
        },
    ];
}
