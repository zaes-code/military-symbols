/**
 * APP-6(E) Version 2: the entities it defines that MIL-STD-2525E Change 1 does not (an APP-6(E) code reads
 * every other entity from 2525E's tables), with their kind and icon type, read from its icon tables.
 *
 * Generated from the standard's text. Do not edit: correct the reading instead.
 */
import type {EntityRow} from './types.js';

/** 59 entities: 4 hierarchy, 53 icon, 2 multipoint. */
export const ENTITIES_APP6E: readonly EntityRow[] = [
    ["01","120700","Medical Evacuation (MEDEVAC)","icon","","","Main"],
    ["05","110600","Satellite, General","icon","","","Main"],
    ["10","110501","Reconnaissance and Liaison Element","icon","","","Full Frame"],
    ["10","130301","Self-Propelled Artillery","icon","","","Main"],
    ["10","140104","Reconnaissance Armoured","icon","","","Full Frame"],
    ["10","161900","NATO Supply Class II","icon","","","Full Frame"],
    ["10","162200","NATO Supply Class V","icon","","","Full Frame"],
    ["10","165800","National Support Element (NSE)","icon","","","Main"],
    ["15","112100","Non-Lethal Grenade Launcher","icon","","","Main"],
    ["20","111901","Displaced Persons/Refugee/Evacuees Camp","icon","","","Full Octagon"],
    ["20","111902","Training Camp","icon","","","Full Octagon"],
    ["20","120801","Military Armoury","icon","","","Full Octagon"],
    ["20","120802","Military Base","icon","","","Full Octagon"],
    ["25","380000","Paths","hierarchy","","",""],
    ["25","380100","Data Path Segment","multipoint","","",""],
    ["25","380200","Data Tunnel","multipoint","","",""],
    ["27","120000","Civilian","hierarchy","","",""],
    ["27","120100","Activity/Task","hierarchy","","",""],
    ["27","120101","Police","icon","","","Main"],
    ["27","120102","Non-Governmental Organization Member or Non-Governmental Organization (NGO)","icon","","","Main"],
    ["27","120103","Government Organization (GO)","icon","","","Main"],
    ["40","110103","Attempted Criminal Activity","icon","","","Main"],
    ["40","110105","Drug Related","icon","","","Main"],
    ["40","131100","Raid on House","icon","","","Full Octagon"],
    ["40","180300","Isolated Personnel","icon","","","Full Octagon"],
    ["60","111100","Security Operations Centre","icon","","","Main"],
    ["60","120100","Criminal","icon","","","Main"],
    ["64","130000","Agent","hierarchy","","",""],
    ["64","130100","Firewall","icon","","","Main"],
    ["64","130200","Firmware","icon","","","Main"],
    ["64","140000","Application","icon","","","Main"],
    ["64","140100","Banking","icon","","","Main"],
    ["64","140300","Search Engine","icon","","","Main"],
    ["64","140400","Social Media","icon","","","Main"],
    ["64","140500","Database","icon","","","Main"],
    ["64","140600","Service","icon","","","Main"],
    ["64","150000","Threat","icon","","","Main"],
    ["64","150100","Malware","icon","","","Main"],
    ["64","150200","Phishing","icon","","","Main"],
    ["64","160000","Data","icon","","","Main"],
    ["64","160100","Digital Currency","icon","","","Main"],
    ["64","160200","Persona","icon","","","Main"],
    ["64","170000","End Point","icon","","","Main"],
    ["64","170100","Server","icon","","","Main"],
    ["64","170200","Workstation","icon","","","Main"],
    ["64","170300","Portable Electronic Device (PED)","icon","","","Main"],
    ["64","170301","Mobile/Smartphone","icon","","","Main"],
    ["64","170302","Tablet","icon","","","Main"],
    ["64","170303","Laptop","icon","","","Main"],
    ["64","170304","Health Monitor","icon","","","Main"],
    ["64","170305","Smartvest","icon","","","Main"],
    ["64","170306","Smartwatch","icon","","","Main"],
    ["64","170307","Wearable","icon","","","Main"],
    ["64","170400","Internet of Things Device","icon","","","Main"],
    ["64","170500","Printer","icon","","","Main"],
    ["64","170600","Router","icon","","","Main"],
    ["64","170700","Switch","icon","","","Main"],
    ["64","170800","Remote Operated Relay (ROR)","icon","","","Main"],
    ["64","180000","Network","icon","","","Main"],
];

/**
 * Those of them MIL-STD-2525D (2014) also defines (its appendices give each an entry), by set and code, with
 * 2525D's own path (its entry's Entity line, then its name, last): a 2525D or APP-6(D) code names them so. Read
 * from the 2525D PDF the same way.
 */
export const APP6E_IN_2525D: Readonly<Record<string, readonly string[]>> = {
    "05110600": ["Military", "Satellite, General"],
    "10130301": ["Fires", "Field Artillery", "Self-Propelled"],
    "10140104": ["Protection", "Chemical Biological Radiological Nuclear Defense", "Reconnaissance Armored"],
    "10161900": ["Sustainment", "NATO Supply Class II"],
    "10162200": ["Sustainment", "NATO Supply Class V"],
    "20111901": ["Installation", "Tented Camp", "Displaced Persons/Refugee/Evacuees Camp"],
    "20111902": ["Installation", "Tented Camp", "Training Camp"],
    "20120801": ["Infrastructure", "Military Infrastructure", "Military Armory"],
    "20120802": ["Infrastructure", "Military Infrastructure", "Military Base"],
    "40110103": ["Incident", "Criminal Activity Incident", "Attempted Criminal Activity"],
    "40110105": ["Incident", "Criminal Activity Incident", "Drug Related"],
    "40131100": ["Operation", "Raid on House"],
    "60120100": ["Infection", "Advanced Persistent Threat (APT)"],
};
