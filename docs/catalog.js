/* Vehicle catalogue for the ThinkDiag OBD reader.
   BRANDS: diagnostic addressing and the control modules this adapter can try.
     mods: [name, request id, response id, unconfirmed?]
       11-bit CAN ids as 3 hex digits; BMW/MINI use extended addressing: tester 6F1,
       module address as 2 hex digits, reply id 6xx.
     kline (optional): K-line modules [name, 'K' + ISO 14230 address, 'KWP', unconfirmed?, pins?]
       used instead of the CAN body modules for models tagged 'kline'. pins: OBD pins the unit's
       K-line is on (default [7]). In ELM327 mode the ThinkDiag only uses the K-line on pin 7.
   MODELS: per brand, [model, generation, years, platform, reach, engines, note, 'kline'?, extra?]
     extra: 'pin12' (airbag on its own K-line, OBD pin 12) or the model's own K-line module list
            (same layout as kline), used instead of the brand's generic one.
     reach  F = UDS/KWP on CAN at the OBD socket: engine and most modules readable
            P = partial: engine (and some units) readable, others use a bus or protocol
                this adapter mode cannot reach (VW TP2.0, Ford MS-CAN, BMW K-line)
            E = generic OBD-II engine data and codes only
   SERVICES: service functions, how they are done for each brand.
   Sources for module ids: VW/PSA from earlier work and logs; Renault from the pyren
   address tables; Ford and Hyundai/Kia from public module lists; BMW addressing from
   the ELM327 extended-addressing example by Quantex. Entries marked unconfirmed (4th
   field = 1) still need a log from a real car. */
window.CAT = (() => {
/* Kia Sorento BL (2002–2010): K-line units with the ISO 14230 address and OBD pins from the official
   ThinkDiag Kia software (V10.86 vehicle data: SYSTEMDATA.BIN comm blocks). All KWP2000 at 10400 baud,
   tester F1. Immobiliser: answers at the engine unit's address (11 or 12) on pin 7; on 2002–2006
   petrol cars it uses address EA with tester EB, which this app does not send. */
const KIA_BL_KLINE = [
 ['Engine, K-line (2.5 CRDi, 2.4, 3.5 V6)', 'K12', 'KWP', 0, [7]], ['Engine, K-line (3.3/3.8 V6, 2007+)', 'K11', 'KWP', 0, [7]],
 ['Gearbox (TCM), K-line', 'K18', 'KWP', 0, [7]], ['4WD / transfer case (TOD), 2007+', 'K19', 'KWP', 0, [7]],
 ['4WD / transfer case (TOD-Auto), 2002–2006', 'K19', 'KWP', 0, [6, 14]],
 ['ABS / ESP, 2007+', 'K20', 'KWP', 0, [8]], ['ABS, 2002–2006', 'K28', 'KWP', 0, [8]],
 ['Airbag (SRS / ACU)', 'K58', 'KWP', 0, [12]], ['Body control (BCM)', 'K40', 'KWP', 0, [12]],
 ['Climate control', 'K98', 'KWP', 0, [12]], ['Power steering (EPS)', 'KE9', 'KWP', 0, [9, 8]],
 ['Tyre pressure (TPMS)', 'K60', 'KWP', 0, [8]], ['Fuel-fired heater (diesel)', 'K01', 'KWP', 0, [12, 11]]];
const BRANDS = {
 psa: {name: 'Peugeot / Citroën / DS / Opel (PSA)', short: 'PSA', kwp: '10C0',
  wmi: ['VF3', 'VR3', 'VF7', 'VR7', 'VXK', '8AD', '9V8', 'VR1', 'W0V'],
  mods: [['Engine (CMM)', '6A8', '688'], ['Automatic gearbox (BVA)', '6A9', '689'], ['ABS / ESP', '6AD', '68D'],
   ['Airbag', '744', '644'], ['BSI body computer', '752', '652'], ['Power steering (DAE)', '6B5', '695'],
   ['Instrument cluster', '75F', '65F'], ['Telematics / nav (NAC/RCC)', '764', '664'], ['Radio', '760', '660'],
   ['Climate control', '76D', '66D'], ['Parking brake (FSE)', '6B3', '693'], ['Park assist sensors (AAS)', '75D', '65D'],
   ['Front radar / camera (ARTIV)', '6B6', '696'], ['Surround camera (AVM)', '74F', '64F', 1], ['Immobiliser (ADC)', '703', '70B', 1],
   ['Alarm', '75C', '65C', 1], ['Suspension', '6B8', '698', 1], ['Diesel additive (PADD)', '6C1', '601', 1],
   ['Gateway (BSP, CMP cars)', '720', '728', 1], ['OBD engine (generic)', '7E0', '7E8']],
  scan: 'psa'},
 vw: {name: 'VW / Audi / Skoda / Seat / Cupra', short: 'VAG', kwp: null,
  wmi: ['WVW', 'WVG', 'WV1', 'WV2', 'WAU', 'WA1', 'TMB', 'VSS', 'WUA', '3VW', '9BW', 'LFV', 'TRU', 'WF1'],
  mods: [['01 Engine', '7E0', '7E8'], ['02 Gearbox', '7E1', '7E9'], ['03 ABS / brakes', '713', '77D'], ['08 Climate control', '746', '7B0'],
   ['09 Central electrics', '70E', '778'], ['15 Airbag', '715', '77F'], ['16 Steering column', '70C', '776'], ['17 Instruments', '714', '77E'],
   ['19 Gateway', '710', '77A'], ['44 Power steering', '712', '77C'], ['53 Parking brake', '752', '7BC'], ['5F Infotainment', '773', '7DD'],
   ['76 Park assist', '70A', '774'], ['42 Door driver', '74A', '7B4'], ['52 Door passenger', '74B', '7B5'], ['62 Door rear left', '73E', '7A8'],
   ['72 Door rear right', '73F', '7A9'], ['25 Immobiliser', '711', '77B'], ['05 Access / start (Kessy)', '732', '79C'], ['13 Adaptive cruise (ACC)', '757', '7C1'],
   ['22 All-wheel drive', '70F', '71D'], ['A5 Front camera', '74F', '7B9'], ['6C Rear-view camera', '769', '7D3'], ['55 Headlight range', '754', '7BE'],
   ['3C Lane assist', '74E', '7B8'], ['65 Tyre pressure (TPMS)', '70B', '775'], ['75 Telematics', '767', '7D1'], ['47 Sound system', '76F', '7D9'],
   ['37 Navigation', '76C', '7D6'], ['51 EV drive motor', '7E6', '7EE'], ['8C EV battery', '7E5', '7ED'], ['C6 EV charger', '765', '7CF']],
  scan: 'vw'},
 kia: {name: 'Kia / Hyundai', short: 'Hyundai-Kia', kwp: '1081',
  wmi: ['KNA', 'KNB', 'KNC', 'KND', 'KNE', 'KNF', 'KNH', 'U5Y', 'U6Y', 'KMH', 'KMF', 'KM8', 'TMA', 'NLH', 'MAL', '5NP', '5XY'],
  mods: [['Engine (ECM)', '7E0', '7E8'], ['Gearbox (TCM)', '7E1', '7E9', 1], ['ABS / ESC', '7D1', '7D9'], ['Airbag (ACU)', '7D2', '7DA', 1],
   ['Power steering (MDPS)', '7D4', '7DC', 1], ['Body control (BCM) / TPMS', '7A0', '7A8'], ['Integrated gateway (IGPM/IBU)', '770', '778'],
   ['Instrument cluster', '7C6', '7CE'], ['Climate control', '7B3', '7BB'], ['Smart key', '7A5', '7AD', 1],
   ['EV battery (BMS)', '7E4', '7EC'], ['EV vehicle control (VCU)', '7E2', '7EA'], ['EV motor control (MCU)', '7E3', '7EB'], ['EV on-board charger (OBC)', '7E5', '7ED'], ['Front radar (SCC)', '7D0', '7D8', 1], ['Forward camera (FCA/LKAS)', '7C4', '7CC', 1], ['Parking assist (PAS)', '7B7', '7BF', 1]],
  /* Older cars (about 2002–2010: Sorento BL, Sportage KM, Santa Fe CM, Tucson JM, Carnival VQ…):
     only the engine (and sometimes the gearbox) is on CAN; airbag, ABS/ESP, 4WD, immobiliser and
     body units speak KWP2000 on the K-line (OBD pin 7). 'K' + ISO 14230 address; the addresses
     follow the SAE J2178 ranges and are unconfirmed: "Find all modules" searches the whole range. */
  kline: [['Airbag (SRS / ACU)', 'K58', 'KWP', 1], ['ABS / ESP', 'K28', 'KWP', 1], ['Gearbox (TCM), K-line', 'K18', 'KWP', 1],
   ['4WD / transfer case (TOD)', 'K20', 'KWP', 1], ['Immobiliser (SMARTRA)', 'KC0', 'KWP', 1], ['Body control (ETACS / BCM)', 'K40', 'KWP', 1],
   ['Instrument cluster', 'K60', 'KWP', 1], ['Climate control', 'K98', 'KWP', 1], ['Engine, K-line', 'K10', 'KWP', 1], ['Engine (diesel), K-line', 'K11', 'KWP', 1]],
  scan: 'plus8'},
 bmw: {name: 'BMW / MINI', short: 'BMW', kwp: '1081', ext: true,
  wmi: ['WBA', 'WBS', 'WBY', 'WBX', 'WMW', 'WMZ', '5UX', '5YM', '4US', 'X4X'],
  mods: [['Airbag (ACSM/MRS)', '01', '601'], ['Central gateway (ZGW)', '10', '610'], ['Engine (DME/DDE)', '12', '612'],
   ['Gearbox (EGS)', '18', '618'], ['Stability control (DSC)', '29', '629'], ['Power steering (EPS)', '30', '630', 1],
   ['Body (FEM/BDC/CAS)', '40', '640'], ['Instrument cluster (KOMBI)', '60', '660'], ['Head unit (CIC/NBT/MGU)', '63', '663', 1],
   ['Footwell / lights (FRM)', '72', '672', 1], ['Climate (IHKA)', '78', '678', 1], ['Junction box (JBE)', '00', '600', 1],
   ['Steering column (SZL)', '02', '602', 1], ['Parking brake (EMF)', '2B', '62B', 1], ['Park distance (PDC/PMA)', '64', '664', 1]],
  scan: 'bmw'},
 renault: {name: 'Renault / Dacia', short: 'Renault', kwp: '1081',
  wmi: ['VF1', 'VF2', 'VF6', 'VF8', 'UU1', 'UU3', 'UU6', 'VS5', '93Y', '8A1', 'X7L', 'MEE'],
  mods: [['Engine (injection)', '7E0', '7E8'], ['Automatic gearbox', '7E1', '7E9', 1], ['ABS / ESP', '740', '760', 1],
   ['Power steering (DAE)', '742', '762', 1], ['Instrument cluster (TDB)', '743', '763', 1], ['Climate control', '744', '764', 1],
   ['Body computer (UCH)', '745', '765'], ['Airbag', '752', '772'], ['Parking brake', '755', '775', 1],
   ['Under-bonnet unit (UPC)', '74D', '76D', 1], ['Radio / R-Link', '712', '732', 1], ['EV battery (LBC)', '7E4', '7EC', 1]],
  scan: 'renault'},
 ford: {name: 'Ford', short: 'Ford', kwp: '1081',
  wmi: ['WF0', 'WF1', 'SFA', 'VS6', 'NM0', 'MNB', 'MAJ', '6FP', '1FA', '1FM', '1FT', '1FD', '2FM', '3FA', '3FM', 'LVS', 'PE1'],
  mods: [['Engine (PCM)', '7E0', '7E8'], ['Gearbox (TCM)', '7E1', '7E9', 1], ['ABS / ESC', '760', '768'], ['Airbag (RCM)', '737', '73F'],
   ['Power steering (PSCM)', '730', '738'], ['Instrument cluster (IPC)', '720', '728'], ['Body control (BCM)', '726', '72E'],
   ['Gateway (GWM)', '716', '71E'], ['Climate (HVAC)', '733', '73B'], ['Parking aid (PAM)', '736', '73E'],
   ['SYNC (APIM)', '7D0', '7D8'], ['Front camera (IPMA)', '706', '70E'], ['Driver door (DDM)', '740', '748'],
   ['Passenger door (PDM)', '741', '749'], ['Tyre pressure (TPMS)', '751', '759', 1], ['Steering angle (SASM)', '797', '79F', 1], ['Audio (ACM)', '727', '72F'], ['Telematics (TCU)', '754', '75C', 1], ['Blind spot (SODL)', '7C4', '7CC', 1]],
  scan: 'plus8'}
};

/* Renault/Dacia: request/response pairs from the pyren address tables (11-bit only). */
const RENAULT_PAIRS = '740-760 704-724 742-762 790-791 751-771 758-778 7E3-7EB 755-775 74E-76E 750-770 7C3-7C9 7C9-7C3 712-732 711-731 7A4-7AC 74B-76B 748-768 753-773 75D-77D 70C-700 745-765 74D-76D 78A-7D7 744-764 74F-76F 723-735 752-772 79C-7BC 74C-76C 756-776 7D6-7D2 7D9-7DB 707-727 7CD-7CF 788-7A8 79D-7BD 718-738 743-763 747-767 714-734 785-7A5 7B7-7BA 7DC-7DD 73D-73E 7D4-7D5 719-739 792-793 75A-77E 795-7B5 7E1-7E9 7CA-7DA 7E2-7EA 7E0-7E8 75C-77C 73F-761 7AA-7AD 782-7A2 780-7A0 7E5-7ED 79B-7BB 7E4-7EC 7D8-7C8 705-725 706-726 713-733 796-7B6 799-7B9 7E6-7EE 6BC-69C 641-5C1 60B-58B 63A-5BA 63B-5BB 73A-4A7 622-484 644-5C4 79A-4B3 638-5B8 637-5B7 716-736 717-737 75B-77B 7D0-7D0'
 .split(' ').map(p => p.split('-').map(x => parseInt(x, 16))).filter(([a, b]) => a !== b);

/* Addresses to try in "Find all modules", per brand. */
function candidates(key) {
 const out = [], add = (tx, rx) => { if (rx >= 0x400 && rx <= 0x7FF && !out.some(o => o[0] === tx)) out.push([tx, rx]) };
 for (let tx = 0x7E0; tx <= 0x7E7; tx++) add(tx, tx + 8);
 const s = BRANDS[key].scan;
 if (s === 'psa') { for (let tx = 0x680; tx <= 0x6FF; tx++) add(tx, tx - 0x20); for (let tx = 0x700; tx <= 0x7DE; tx++) add(tx, tx - 0x100) }
 else if (s === 'vw') for (let tx = 0x700; tx <= 0x795; tx++) add(tx, tx + 0x6A);
 else if (s === 'plus8') for (let tx = 0x700; tx <= 0x7D7; tx++) add(tx, tx + 8);
 else if (s === 'renault') for (const [tx, rx] of RENAULT_PAIRS) add(tx, rx);
 else if (s === 'bmw') { out.length = 0; for (let a = 0; a <= 0x7F; a++) out.push([a, 0x600 + a]) }
 return out;
}

const PSAENG = '1.0/1.2 VTi & PureTech (EB0/EB2), 1.4/1.6 VTi & THP (EP3/EP6), 1.4/1.6 HDi (DV4/DV6), 1.6 BlueHDi (DV6), 1.5 BlueHDi (DV5), 2.0 HDi/BlueHDi (DW10), 2.2 HDi (DW12)';
const PSANEW = '1.2 PureTech (EB2), 1.6 PureTech/THP (EP6), 1.5 BlueHDi (DV5), 2.0 BlueHDi (DW10), Hybrid / plug-in hybrid, Electric (e-)';
const VWOLD = '1.2/1.4/1.6 MPI, 1.4/1.8/2.0 TSI-TFSI (EA111/EA888 gen1-2), 1.6/2.0 FSI, 1.9/2.0 TDI PD, 1.6/2.0 TDI CR (EA189)';
const VWMQB = '1.0 TSI (EA211), 1.2/1.4/1.5 TSI (EA211), 1.8/2.0 TSI (EA888 gen3), 1.6/2.0 TDI (EA288), 2.0 TDI EVO (EA288 evo), GTE / e-Hybrid, Electric';
const KIAENG = '1.0 MPi/T-GDi (Kappa), 1.2/1.25 MPi (Kappa), 1.4/1.6 MPi-GDi (Gamma), 1.6 T-GDi (Gamma II), 2.0 MPi/GDi (Nu), 1.4/1.6 CRDi (U2), 2.0/2.2 CRDi (R), Hybrid / plug-in hybrid, Electric';
const BMWENG = '1.5/2.0 petrol (B38/B48, N13/N20), 3.0 petrol (N52/N55/B58), 1.5/2.0 diesel (B37/B47, N47), 3.0 diesel (N57/B57), plug-in hybrid, Electric';
const MINIENG = 'One/Cooper 1.4/1.6 (N12/N16), Cooper S 1.6 turbo (N14/N18), Cooper D 1.6 (PSA DV6) / 2.0 (N47), F-series One/Cooper 1.2-1.5 (B38), Cooper S 2.0 (B46/B48), Cooper D (B37/B47), Electric (SE)';
const RENENG = '0.9 TCe (H4Bt), 1.0 SCe (B4D/H4D), 1.0 TCe (H4Dt), 1.2 TCe (H5Ft), 1.3 TCe (H5Ht), 1.2/1.4/1.6 16V (D4F/K4J/K4M), 1.5 dCi / Blue dCi (K9K), 1.6 dCi (R9M), 2.0 dCi (M9R), E-Tech hybrid, Electric';
const FORDENG = '1.0 EcoBoost (Fox), 1.25/1.4/1.6 Duratec/Ti-VCT (Sigma), 1.5/1.6 EcoBoost, 2.0/2.3 EcoBoost, 1.4/1.6 TDCi (DV), 1.5 TDCi/EcoBlue, 1.8/2.0 TDCi (Duratorq), 2.0 EcoBlue, 2.2 TDCi (Puma), Hybrid / mild hybrid, Electric';

const MODELS = {
 psa: [
  ['Peugeot 206', 'T1', '1998–2012', 'PF1', 'E', PSAENG, 'Pre-2004 cars use K-line for most modules.'],
  ['Peugeot 207', 'A7', '2006–2014', 'PF1', 'P', PSAENG, 'Some body units on K-line or the comfort CAN.'],
  ['Peugeot 208', 'A9', '2012–2019', 'PF1', 'F', PSAENG],
  ['Peugeot 208', 'P21', '2019–', 'CMP / e-CMP', 'F', PSANEW],
  ['Peugeot 2008', 'A94', '2013–2019', 'PF1', 'F', PSAENG],
  ['Peugeot 2008', 'P24', '2019–', 'CMP / e-CMP', 'F', PSANEW],
  ['Peugeot 307', 'T5/T6', '2001–2008', 'PF2', 'P', PSAENG],
  ['Peugeot 308', 'T7', '2007–2013', 'PF2', 'P', PSAENG],
  ['Peugeot 308', 'T9', '2013–2021', 'EMP2', 'F', PSAENG],
  ['Peugeot 308', 'P5', '2021–', 'EMP2 v3', 'F', PSANEW],
  ['Peugeot 3008', 'T84', '2009–2016', 'PF2', 'F', PSAENG],
  ['Peugeot 3008', 'P84', '2016–2023', 'EMP2', 'F', PSANEW],
  ['Peugeot 5008', 'T87', '2009–2017', 'PF2', 'F', PSAENG],
  ['Peugeot 5008', 'P87', '2017–2024', 'EMP2', 'F', PSANEW],
  ['Peugeot 407', 'D2', '2004–2011', 'PF3', 'P', PSAENG],
  ['Peugeot 508', 'W2', '2010–2018', 'PF3', 'F', PSAENG],
  ['Peugeot 508', 'R8', '2018–', 'EMP2', 'F', PSANEW],
  ['Peugeot Partner / Citroën Berlingo', 'B9', '2008–2018', 'PF2', 'F', PSAENG],
  ['Peugeot Rifter-Partner / Citroën Berlingo / Opel Combo', 'K9', '2018–', 'EMP2', 'F', PSANEW],
  ['Peugeot Expert / Citroën Jumpy / Opel Vivaro', 'K0', '2016–', 'EMP2', 'F', PSANEW],
  ['Peugeot Boxer / Citroën Jumper', '250/290', '2006–', 'Fiat Ducato base', 'P', '2.2 HDi (Ford Puma), 3.0 HDi, 2.0/2.2 BlueHDi', 'Fiat-based: module ids differ from other PSA cars; use Find all modules.'],
  ['Citroën C3', 'A51', '2009–2016', 'PF1', 'F', PSAENG],
  ['Citroën C3', 'B618', '2016–2024', 'PF1', 'F', PSANEW],
  ['Citroën C4', 'B7', '2010–2018', 'PF2', 'F', PSAENG],
  ['Citroën C4 Picasso / Grand Picasso', 'B78', '2013–2022', 'EMP2', 'F', PSAENG],
  ['Citroën C5 Aircross', 'C84', '2018–', 'EMP2', 'F', PSANEW],
  ['Citroën C-Elysée / Peugeot 301', 'M43', '2012–2022', 'PF1', 'F', PSAENG],
  ['DS3 / DS4 / DS5', '', '2009–2019', 'PF1 / PF2', 'F', PSAENG],
  ['Opel Corsa F / Mokka B / Crossland / Grandland', '', '2017–', 'CMP / EMP2', 'F', PSANEW]],
 vw: [
  ['VW Golf', 'Mk5 (1K)', '2003–2008', 'PQ35', 'E', VWOLD, 'Modules use TP2.0, which a ThinkDiag in ELM mode cannot reach.'],
  ['VW Golf', 'Mk6 (5K)', '2008–2013', 'PQ35', 'P', VWOLD, 'Common-rail TDI and DSG answer UDS; body modules use TP2.0.'],
  ['VW Golf', 'Mk7 (AU)', '2012–2020', 'MQB', 'F', VWMQB],
  ['VW Golf', 'Mk8 (CD)', '2019–', 'MQB evo', 'F', VWMQB, 'Some functions behind the gateway need online access (SFD) to write.'],
  ['VW Polo', '9N', '2002–2009', 'PQ24', 'E', VWOLD],
  ['VW Polo', '6R / 6C', '2009–2017', 'PQ25', 'P', VWOLD + ', 1.2 TSI, 1.4 TDI'],
  ['VW Polo', 'AW', '2017–', 'MQB A0', 'F', VWMQB],
  ['VW Passat', 'B6 (3C)', '2005–2010', 'PQ46', 'E', VWOLD],
  ['VW Passat', 'B7', '2010–2014', 'PQ46', 'P', VWOLD],
  ['VW Passat', 'B8 (3G)', '2014–2023', 'MQB', 'F', VWMQB],
  ['VW Passat', 'B9', '2023–', 'MQB evo', 'F', VWMQB],
  ['VW Tiguan', '5N', '2007–2016', 'PQ35', 'P', VWOLD],
  ['VW Tiguan', 'AD / BW', '2016–2024', 'MQB', 'F', VWMQB],
  ['VW Touran', '1T', '2003–2015', 'PQ35', 'P', VWOLD],
  ['VW Touran', '5T', '2015–', 'MQB', 'F', VWMQB],
  ['VW T-Roc / T-Cross / Taigo', '', '2017–', 'MQB / MQB A0', 'F', VWMQB],
  ['VW up! / Skoda Citigo / Seat Mii', 'AA', '2011–2023', 'NSF', 'P', '1.0 MPI, 1.0 TSI, Electric'],
  ['VW Caddy', '2K', '2004–2020', 'PQ35', 'P', VWOLD],
  ['VW Caddy', 'SB', '2020–', 'MQB', 'F', VWMQB],
  ['VW Transporter', 'T5', '2003–2015', 'T5', 'E', '1.9/2.5 TDI PD, 2.0 TDI CR, 2.0 TSI'],
  ['VW Transporter', 'T6 / T6.1', '2015–', 'T6', 'P', '2.0 TDI (EA288), 2.0 TSI'],
  ['VW Sharan / Seat Alhambra', '7N', '2010–2022', 'PQ46', 'P', VWOLD],
  ['VW Arteon', '3H', '2017–', 'MQB', 'F', VWMQB],
  ['VW ID.3 / ID.4 / ID.5 / Skoda Enyaq / Cupra Born', '', '2020–', 'MEB', 'F', 'Electric', 'Electric: no engine OBD data; read modules instead.'],
  ['Audi A3', '8P', '2003–2012', 'PQ35', 'P', VWOLD],
  ['Audi A3', '8V', '2012–2020', 'MQB', 'F', VWMQB],
  ['Audi A3', '8Y', '2020–', 'MQB evo', 'F', VWMQB],
  ['Audi A4', 'B7', '2004–2008', 'PL46', 'E', VWOLD],
  ['Audi A4 / A5 / Q5', 'B8 / 8R', '2008–2017', 'MLB', 'F', VWOLD + ', 3.0 TDI', 'Audi module ids may differ: use Find all modules.'],
  ['Audi A4 / A5 / Q5', 'B9 / FY', '2015–', 'MLB evo', 'F', VWMQB + ', 3.0 TDI'],
  ['Audi A6', 'C7', '2011–2018', 'MLB', 'F', VWOLD + ', 3.0 TDI'],
  ['Audi A6', 'C8', '2018–', 'MLB evo', 'F', VWMQB + ', 3.0 TDI'],
  ['Audi Q3', '8U', '2011–2018', 'PQ35', 'P', VWOLD],
  ['Audi Q3', 'F3', '2018–', 'MQB', 'F', VWMQB],
  ['Skoda Octavia', '1Z (Mk2)', '2004–2013', 'PQ35', 'P', VWOLD],
  ['Skoda Octavia', '5E (Mk3)', '2013–2020', 'MQB', 'F', VWMQB],
  ['Skoda Octavia', 'NX (Mk4)', '2020–', 'MQB evo', 'F', VWMQB],
  ['Skoda Fabia', '5J (Mk2)', '2007–2014', 'PQ25', 'P', VWOLD],
  ['Skoda Fabia', 'NJ (Mk3)', '2014–2021', 'PQ26', 'P', VWOLD + ', 1.0 MPI/TSI (EA211)'],
  ['Skoda Fabia', 'PJ (Mk4)', '2021–', 'MQB A0', 'F', VWMQB],
  ['Skoda Superb', '3T (Mk2)', '2008–2015', 'PQ46', 'P', VWOLD],
  ['Skoda Superb', '3V (Mk3)', '2015–2023', 'MQB', 'F', VWMQB],
  ['Skoda Kodiaq / Karoq / Kamiq / Scala', '', '2016–', 'MQB / MQB A0', 'F', VWMQB],
  ['Skoda Rapid / Seat Toledo', 'NH', '2012–2019', 'PQ25', 'P', VWOLD],
  ['Seat Leon', '1P (Mk2)', '2005–2012', 'PQ35', 'P', VWOLD],
  ['Seat Leon', '5F (Mk3)', '2012–2020', 'MQB', 'F', VWMQB],
  ['Seat Leon / Cupra Leon', 'KL (Mk4)', '2020–', 'MQB evo', 'F', VWMQB],
  ['Seat Ibiza', '6J', '2008–2017', 'PQ25', 'P', VWOLD],
  ['Seat Ibiza / Arona', 'KJ', '2017–', 'MQB A0', 'F', VWMQB],
  ['Seat Ateca / Tarraco / Cupra Formentor', '', '2016–', 'MQB', 'F', VWMQB]],
 kia: [
  ['Kia Picanto', 'SA', '2004–2011', 'Hyundai-Kia', 'P', '1.0/1.1 (Epsilon), 1.1 CRDi', 'Engine on CAN or K-line; airbag and ABS on the K-line (pin 7).', 'kline'],
  ['Kia Picanto', 'TA', '2011–2017', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Picanto', 'JA', '2017–', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Rio', 'JB', '2005–2011', 'Hyundai-Kia', 'P', '1.4/1.6 CVVT (Alpha/Gamma), 1.5 CRDi (U)', 'Engine on CAN or K-line; airbag, ABS and body units on the K-line (pin 7).', 'kline'],
  ['Kia Rio', 'UB', '2011–2017', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Rio / Stonic', 'YB', '2017–2023', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia cee\'d / pro_cee\'d', 'ED', '2006–2012', 'Hyundai-Kia', 'P', '1.4/1.6 CVVT (Gamma), 2.0 CVVT (Beta), 1.6/2.0 CRDi (U/D4EA)', 'Engine on CAN; airbag, ABS/ESP and body units partly on the K-line (pin 7), KWP2000.', 'kline'],
  ['Kia cee\'d', 'JD', '2012–2018', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Ceed / XCeed / ProCeed', 'CD', '2018–', 'K2', 'F', KIAENG],
  ['Kia Sportage', 'KM', '2004–2010', 'Hyundai-Kia', 'P', '2.0 MPi (G4GC), 2.7 V6 (G6BA), 2.0 CRDi (D4EA)', 'Engine on CAN or K-line; airbag, ABS and body units on the K-line (pin 7).', 'kline'],
  ['Kia Carnival / Sedona', 'VQ', '2006–2014', 'Hyundai-Kia', 'P', '2.7 V6 (G6EA), 3.5/3.8 V6, 2.9 CRDi (J3), 2.2 CRDi (R)', 'Older units on the K-line (pin 7).', 'kline'],
  ['Kia Carens', 'UN', '2006–2013', 'Hyundai-Kia', 'P', '1.6/2.0 CVVT, 2.0 CRDi (D4EA)', 'Engine on CAN; airbag, ABS/ESP and body units on the K-line (pin 7).', 'kline'],
  ['Kia Carens', 'RP', '2013–2019', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Magentis / Optima', 'MG', '2005–2010', 'Hyundai-Kia', 'P', '2.0/2.4 (Theta), 2.7 V6, 2.0 CRDi (D4EA)', 'Engine on CAN; airbag, ABS/ESP and body units on the K-line (pin 7).', 'kline'],
  ['Kia Optima', 'TF', '2010–2015', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Soul', 'AM', '2008–2013', 'Hyundai-Kia', 'P', '1.6 CVVT/GDi (Gamma), 2.0 (Beta/Nu), 1.6 CRDi (U2)', 'Mostly CAN; some early units (airbag, ABS) on the K-line (pin 7).', 'kline'],
  ['Kia Venga', 'YN', '2010–2019', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Opirus', 'GH', '2003–2010', 'Hyundai-Kia', 'P', '3.5/3.8 V6, 2.7 V6', 'Body, airbag and ABS units on the K-line (pin 7).', 'kline'],
  ['Kia Sportage', 'SL', '2010–2015', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Sportage', 'QL', '2015–2021', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Sportage', 'NQ5', '2021–', 'N3', 'F', KIAENG],
  ['Kia Niro', 'DE', '2016–2022', 'Hyundai-Kia', 'F', 'Hybrid, plug-in hybrid (1.6 GDi), Electric'],
  ['Kia Niro', 'SG2', '2022–', 'K3', 'F', 'Hybrid, plug-in hybrid (1.6 GDi), Electric'],
  ['Kia Sorento', 'BL', '2002–2009', 'Hyundai-Kia', 'P', '2.5 CRDi (D4CB), 2.4 MPi (G4JS), 3.3 V6 (G6DB), 3.5 V6 (G6CU), 3.8 V6 (G6DA)', 'Engine on CAN (2007+ facelift) or K-line. On the K-line at OBD pin 7 (read by this app): engine (address 11/12), gearbox (18), 4WD/TOD 2007+ (19) and the immobiliser. On other OBD pins, which the ThinkDiag in ELM327 mode does not use: airbag 12, ABS/ESP 8, body/climate 12, power steering 9 or 8, TPMS 8, 2002–2006 TOD-Auto 6/14. Addresses and pins from the official ThinkDiag Kia software.', 'kline', KIA_BL_KLINE],
  ['Kia Sorento', 'XM', '2009–2014', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Sorento', 'UM', '2014–2020', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Sorento', 'MQ4', '2020–', 'N3', 'F', KIAENG],
  ['Kia Optima', 'JF', '2015–2020', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia Soul', 'PS / SK3', '2014–', 'Hyundai-Kia', 'F', KIAENG],
  ['Kia EV6 / EV9', '', '2021–', 'E-GMP', 'F', 'Electric'],
  ['Hyundai Getz', 'TB', '2002–2011', 'Hyundai-Kia', 'P', '1.1/1.3/1.4/1.6, 1.5 CRDi', 'Engine on CAN or K-line; airbag and ABS on the K-line (pin 7).', 'kline'],
  ['Hyundai i10', 'PA', '2007–2013', 'Hyundai-Kia', 'P', '1.0/1.1/1.2, 1.1 CRDi', 'Engine on CAN; airbag and ABS partly on the K-line (pin 7).', 'kline'],
  ['Hyundai Accent', 'MC', '2006–2011', 'Hyundai-Kia', 'P', '1.4/1.6 CVVT, 1.5 CRDi', 'Engine on CAN or K-line; airbag and ABS on the K-line (pin 7).', 'kline'],
  ['Hyundai Elantra', 'HD', '2006–2011', 'Hyundai-Kia', 'P', '1.6/2.0 CVVT, 1.6/2.0 CRDi', 'Engine on CAN; airbag and ABS partly on the K-line (pin 7).', 'kline'],
  ['Hyundai Sonata', 'NF', '2005–2010', 'Hyundai-Kia', 'P', '2.0/2.4 (Theta), 3.3 V6, 2.0 CRDi', 'Engine on CAN; airbag, ABS/ESP and body units on the K-line (pin 7).', 'kline'],
  ['Hyundai i10', 'IA / AC3', '2013–', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai i20', 'PB', '2008–2014', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai i20', 'GB', '2014–2020', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai i20 / Bayon', 'BC3', '2020–', 'K2', 'F', KIAENG],
  ['Hyundai i30', 'FD', '2007–2012', 'Hyundai-Kia', 'P', '1.4/1.6 CVVT (Gamma), 2.0 CVVT (Beta), 1.6/2.0 CRDi', 'Engine on CAN; airbag, ABS/ESP and body units partly on the K-line (pin 7), KWP2000.', 'kline'],
  ['Hyundai i30', 'GD', '2012–2017', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai i30', 'PD', '2017–', 'K2', 'F', KIAENG],
  ['Hyundai Tucson', 'JM', '2004–2010', 'Hyundai-Kia', 'P', '2.0 MPi (G4GC), 2.7 V6 (G6BA), 2.0 CRDi (D4EA)', 'Engine on CAN or K-line; airbag, ABS and body units on the K-line (pin 7).', 'kline'],
  ['Hyundai Santa Fe', 'CM', '2006–2012', 'Hyundai-Kia', 'P', '2.2 CRDi (D4EB), 2.7 V6 (G6EA), 2.4 MPi (G4KE), 3.3 V6 (G6DB)', 'Engine on CAN; airbag, ABS/ESP, 4WD and body units mostly on the K-line (pin 7).', 'kline'],
  ['Hyundai ix35 / Tucson', 'LM', '2009–2015', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai Tucson', 'TL', '2015–2020', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai Tucson', 'NX4', '2020–', 'N3', 'F', KIAENG],
  ['Hyundai Kona', 'OS', '2017–2023', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai Kona', 'SX2', '2023–', 'K3', 'F', KIAENG],
  ['Hyundai Santa Fe', 'DM', '2012–2018', 'Hyundai-Kia', 'F', KIAENG],
  ['Hyundai Santa Fe', 'TM', '2018–2023', 'N3', 'F', KIAENG],
  ['Hyundai Ioniq', 'AE', '2016–2022', 'Hyundai-Kia', 'F', 'Hybrid, plug-in hybrid (1.6 GDi), Electric'],
  ['Hyundai Ioniq 5 / Ioniq 6', '', '2021–', 'E-GMP', 'F', 'Electric']],
 bmw: [
  ['BMW 1 Series', 'E81/E87', '2004–2011', 'E-series', 'P', BMWENG, 'Cars built before about 03/2007 use K-line (not reachable); later ones D-CAN.'],
  ['BMW 1 Series', 'F20/F21', '2011–2019', 'F-series', 'F', BMWENG],
  ['BMW 1 Series', 'F40', '2019–', 'FAAR', 'F', BMWENG],
  ['BMW 2 Series Active/Gran Tourer', 'F45/F46', '2014–2021', 'UKL', 'F', BMWENG],
  ['BMW 3 Series', 'E90–E93', '2005–2013', 'E-series', 'P', BMWENG, 'Cars built before about 03/2007 use K-line (not reachable); later ones D-CAN.'],
  ['BMW 3 Series', 'F30/F31/F34', '2012–2019', 'F-series', 'F', BMWENG],
  ['BMW 3 Series', 'G20/G21', '2019–', 'CLAR', 'F', BMWENG],
  ['BMW 5 Series', 'E60/E61', '2003–2010', 'E-series', 'P', BMWENG, 'Cars built before about 03/2007 use K-line (not reachable); later ones D-CAN.'],
  ['BMW 5 Series', 'F10/F11', '2010–2017', 'F-series', 'F', BMWENG],
  ['BMW 5 Series', 'G30/G31', '2017–2023', 'CLAR', 'F', BMWENG],
  ['BMW X1', 'E84', '2009–2015', 'E-series', 'P', BMWENG],
  ['BMW X1', 'F48', '2015–2022', 'UKL', 'F', BMWENG],
  ['BMW X1', 'U11', '2022–', 'FAAR', 'F', BMWENG],
  ['BMW X3', 'E83', '2003–2010', 'E-series', 'E', BMWENG],
  ['BMW X3', 'F25', '2010–2017', 'F-series', 'F', BMWENG],
  ['BMW X3', 'G01', '2017–', 'CLAR', 'F', BMWENG],
  ['BMW X5', 'E70', '2007–2013', 'E-series', 'P', BMWENG],
  ['BMW X5', 'F15', '2013–2018', 'F-series', 'F', BMWENG],
  ['BMW X5', 'G05', '2018–', 'CLAR', 'F', BMWENG],
  ['MINI Hatch', 'R56', '2006–2013', 'R-series', 'P', MINIENG, 'Cars built before about 03/2007 use K-line; later ones D-CAN.'],
  ['MINI Clubman / Countryman / Paceman', 'R55/R60/R61', '2007–2016', 'R-series', 'P', MINIENG],
  ['MINI Hatch', 'F55/F56/F57', '2014–2024', 'UKL', 'F', MINIENG],
  ['MINI Clubman', 'F54', '2015–2024', 'UKL', 'F', MINIENG],
  ['MINI Countryman', 'F60', '2017–2024', 'UKL', 'F', MINIENG],
  ['MINI Cooper / Countryman', 'J01/U25', '2024–', '', 'F', MINIENG]],
 renault: [
  ['Renault Clio', 'III', '2005–2014', 'B', 'P', RENENG, 'Older units may use K-line (KWP2000).'],
  ['Renault Clio', 'IV', '2012–2019', 'B', 'F', RENENG],
  ['Renault Clio', 'V', '2019–', 'CMF-B', 'F', RENENG, 'Newer Renaults may have a secure gateway that blocks clearing some modules.'],
  ['Renault Megane', 'II', '2002–2009', 'C', 'P', RENENG, 'Older units may use K-line (KWP2000).'],
  ['Renault Megane / Fluence', 'III', '2008–2016', 'C', 'F', RENENG],
  ['Renault Megane', 'IV', '2015–2023', 'CMF-C/D', 'F', RENENG],
  ['Renault Scenic', 'III', '2009–2016', 'C', 'F', RENENG],
  ['Renault Scenic', 'IV', '2016–2022', 'CMF-C/D', 'F', RENENG],
  ['Renault Captur', 'I', '2013–2019', 'B', 'F', RENENG],
  ['Renault Captur', 'II', '2019–', 'CMF-B', 'F', RENENG, 'Newer Renaults may have a secure gateway that blocks clearing some modules.'],
  ['Renault Kadjar', '', '2015–2022', 'CMF-C/D', 'F', RENENG],
  ['Renault Austral / Arkana', '', '2019–', 'CMF', 'F', RENENG],
  ['Renault Laguna', 'III', '2007–2015', 'D', 'F', RENENG],
  ['Renault Talisman / Espace V', '', '2015–2022', 'CMF-C/D', 'F', RENENG],
  ['Renault Kangoo', 'II', '2008–2021', 'C', 'F', RENENG],
  ['Renault Trafic', 'III', '2014–', 'X82', 'F', '1.6 dCi (R9M), 2.0 dCi (M9R)'],
  ['Renault Master', 'III', '2010–', 'X62', 'F', '2.3 dCi (M9T)'],
  ['Renault Zoe', '', '2012–', 'B', 'F', 'Electric'],
  ['Dacia Logan / Sandero', 'I', '2004–2012', 'B0', 'P', RENENG, 'Older units may use K-line (KWP2000).'],
  ['Dacia Logan / Sandero / Stepway', 'II', '2012–2020', 'B0', 'F', RENENG],
  ['Dacia Sandero / Logan', 'III', '2020–', 'CMF-B', 'F', RENENG],
  ['Dacia Duster', 'I', '2010–2017', 'B0', 'F', RENENG],
  ['Dacia Duster', 'II', '2017–2024', 'B0', 'F', RENENG],
  ['Dacia Lodgy / Dokker', '', '2012–2021', 'B0', 'F', RENENG],
  ['Dacia Jogger / Spring', '', '2021–', 'CMF-B', 'F', RENENG]],
 ford: [
  ['Ford Fiesta', 'Mk6', '2002–2008', 'B3', 'P', FORDENG, 'Body modules on MS-CAN (OBD pins 3/11), which an ELM adapter cannot switch to.'],
  ['Ford Fiesta / B-Max', 'Mk7', '2008–2017', 'B2E', 'P', FORDENG, 'Body modules on MS-CAN (OBD pins 3/11), which an ELM adapter cannot switch to.'],
  ['Ford Fiesta', 'Mk8', '2017–2023', 'B2E', 'F', FORDENG],
  ['Ford Focus', 'Mk2', '2004–2011', 'C1', 'P', FORDENG, 'Body modules on MS-CAN (OBD pins 3/11), which an ELM adapter cannot switch to.'],
  ['Ford Focus / C-Max', 'Mk3', '2011–2018', 'C1', 'P', FORDENG, 'Body modules on MS-CAN (OBD pins 3/11), which an ELM adapter cannot switch to.'],
  ['Ford Focus', 'Mk4', '2018–2025', 'C2', 'F', FORDENG],
  ['Ford Mondeo', 'Mk4', '2007–2014', 'EUCD', 'P', FORDENG, 'Body modules on MS-CAN.'],
  ['Ford Mondeo / S-Max / Galaxy', 'Mk5', '2014–2023', 'CD4', 'F', FORDENG],
  ['Ford Kuga', 'Mk1', '2008–2012', 'C1', 'P', FORDENG, 'Body modules on MS-CAN.'],
  ['Ford Kuga', 'Mk2', '2012–2019', 'C1', 'P', FORDENG, 'Body modules on MS-CAN.'],
  ['Ford Kuga', 'Mk3', '2019–', 'C2', 'F', FORDENG],
  ['Ford EcoSport', '', '2013–2022', 'B2E', 'P', FORDENG],
  ['Ford Puma', '', '2019–', 'B2E', 'F', FORDENG],
  ['Ford Transit', 'Mk7', '2006–2014', 'V347', 'P', '2.2/2.4 TDCi (Duratorq)'],
  ['Ford Transit / Transit Custom', 'Mk8', '2013–', 'V363/V362', 'P', '2.2 TDCi, 2.0 EcoBlue, Electric', 'Newer vans (about 2019+) route all modules through the gateway.'],
  ['Ford Transit Connect / Courier', '', '2013–', 'C1/B2E', 'P', FORDENG],
  ['Ford Ranger', 'PX', '2011–2022', 'T6', 'P', '2.2/3.2 TDCi, 2.0 EcoBlue'],
  ['Ford Mustang Mach-E', '', '2020–', 'GE1', 'F', 'Electric']]
};

/* Service functions.
   how: app = this app does it; manual = no tool needed; tool = needs a brand tool or
   the ThinkDiag app's reset menu (security access or routines this app does not send). */
const SERVICES = [
 {id: 'oil', name: 'Oil service reset', when: 'After an oil and filter change.', fuel: 'ice',
  how: {
   psa: ['manual', 'Most Peugeot/Citroën: ignition off, press and hold the trip reset button on the cluster, switch the ignition on and keep holding for about 10 s until the display shows =0 and the spanner goes out. Cars with a touchscreen cluster: Settings › Vehicle › Maintenance.'],
   vw: ['manual', 'Cars with a menu on the cluster (Golf 6 on): Settings › Service › Reset, or Car › Settings › Service on the touchscreen. Older clusters: ignition off, hold the 0.0/SET button, switch the ignition on, release, then press the clock button within 20 s until the service text clears. Also needs the oil-type adaptation with a tool on flexible-service (LongLife) cars.'],
   kia: ['manual', 'Cluster menu: User settings › Service interval › Reset (use the OK button on the steering wheel). Older cars: ignition on, press the TRIP button until the service display shows, then hold RESET.'],
   bmw: ['manual', 'Condition Based Service: ignition on (engine off), press and hold the trip reset button about 10 s until the first service item shows, tap to step to Engine oil, hold until “Reset?” shows and hold again. iDrive cars: Vehicle info › Vehicle status › Service required › Engine oil › Reset.'],
   renault: ['manual', 'Ignition on, press the trip button repeatedly until the oil service interval shows, then hold it about 10 s until the display flashes and shows the new interval. Newer cars: Vehicle › Maintenance in the menu.'],
   ford: ['manual', 'Cluster with a menu: Settings or Information › Oil life › hold OK until reset. Older cars (Fiesta Mk6, Focus Mk2): ignition on, press the brake and accelerator fully together and hold about 20 s until “Service interval reset” shows.']}},
 {id: 'sas', name: 'Steering angle sensor calibration', when: 'After an alignment, steering or suspension work, battery disconnect, or ESP/steering codes (e.g. U1205, C0051, Hyundai/Kia C1259–C1261).',
  how: {_: ['manual', 'Self-calibrating sensors: engine running, car stationary, turn the wheel slowly fully left, fully right, then back to centre; drive straight for 100 m. If the ESP light stays on or the code returns, it needs zero-point calibration with a brand tool (VW: 44/03 basic settings; PSA: Diagbox ESP init; BMW: DSC SZL calibration; Ford: PSCM/ABS SASM calibration).'],
   kia: ['tool', 'Hyundai/Kia: first try the full-lock procedure (engine running, wheel fully left, fully right, back to centre, drive straight). If the MDPS or ESC light stays on or C1259–C1261 returns, the sensor needs calibrating with a tool: ESC “SAS calibration” and, on cars with column-type MDPS, MDPS “ASP calibration” (GDS at the dealer or the ThinkDiag app). Check the MDPS connectors and fuse first.'],
   bmw: ['tool', 'BMW/MINI: DSC steering-angle offset calibration with a tool after alignment. Try the full-lock procedure first after a battery disconnect.']}},
 {id: 'pedal', name: 'Accelerator pedal / throttle body adaptation', when: 'After cleaning or replacing the throttle body or pedal, battery disconnect with unstable idle, or throttle codes (P0120–P0123, P2100–P2135).', fuel: 'petrol',
  how: {
   psa: ['manual', 'Most PSA petrol engines learn at ignition on: ignition on 10 s without starting, off 10 s, then start and idle 2–3 minutes with everything off. If idle stays unstable, use Diagbox / the ThinkDiag throttle-matching function.'],
   vw: ['tool', 'Basic settings in the engine module (throttle valve adaptation, block 060 or the guided function). Ignition on, engine off, coolant above 80 °C, no faults stored. Use the ThinkDiag app’s throttle matching or VCDS/ODIS.'],
   kia: ['manual', 'Hyundai/Kia idle relearn: ignition on 10 s (no start), start and idle 10 minutes with A/C, lights and fan off, then drive. If idle is still poor, use the tool’s ETC relearn.'],
   bmw: ['tool', 'DME adaptation reset with a tool, then idle 10 minutes. Without a tool: idle after a cold start until warm.'],
   renault: ['manual', 'Renault petrol: the throttle learns its stops at each ignition on. Ignition on 10 s, off 10 s, then start. If the code returns, run throttle programming with a tool.'],
   ford: ['manual', 'Ford: idle 2–3 minutes with all loads off, then drive normally; the PCM relearns over a few drives. A KAM reset (battery disconnect 15 minutes) clears old learned values.']}},
 {id: 'bat', name: 'Battery registration / battery monitor reset', when: 'After fitting a new battery on cars with an intelligent battery sensor or start-stop.',
  how: {
   bmw: ['tool', 'Required: register the new battery (capacity and type) in the DME/BDC, otherwise it is overcharged and start-stop misbehaves. Use the ThinkDiag Battery Matching function, ISTA or similar.'],
   vw: ['tool', 'Start-stop cars: battery adaptation in 19 Gateway (J367 battery monitor), with the new battery’s part number and serial. Use the ThinkDiag Battery Matching or VCDS/ODIS.'],
   psa: ['tool', 'Start-stop (STT) cars: battery replacement procedure in Diagbox (BSI). Other cars: no registration; reset the clock and window one-touch after fitting.'],
   ford: ['tool', 'Battery monitoring system (BMS) reset after replacing the battery on cars with a sensor on the negative terminal. Ford IDS/FDRS or the ThinkDiag BMS reset. If not done, the sensor relearns over about 8 hours of the car sleeping.'],
   kia: ['manual', 'Most Hyundai/Kia: no coding. The battery sensor relearns after the car sleeps for some hours. ISG (start-stop) may stay inactive until then.'],
   renault: ['manual', 'Most Renault/Dacia: no registration. Start-stop cars may need the battery-change procedure in the UCH with a tool for start-stop to work again.']}},
 {id: 'epb', name: 'Electronic parking brake service mode', when: 'Before changing rear pads or discs on cars with an electric parking brake.',
  how: {_: ['tool', 'The caliper motors must be driven fully open by a tool (service/maintenance mode) before pushing the pistons back, then closed and calibrated afterwards. Never force the piston back with the motor fitted. Use the ThinkDiag EPB reset function or the dealer tool (VW 53, PSA FSE, Renault parking brake, BMW EMF, Ford ABS/EPB, Hyundai-Kia EPB).']}},
 {id: 'dpf', name: 'DPF regeneration and DPF data', when: 'DPF warning light, P2002/P2463, poor pull on a diesel.', fuel: 'diesel',
  how: {_: ['app', 'This app: open Live data and graph DPF pressure, DPF temperature and soot load if the engine reports them (standard PIDs 7A–7C, 83). To regenerate: drive 15–20 minutes at a steady 2,500–3,000 rpm (motorway, a gear lower). A forced (static) regeneration or a new-DPF reset needs a tool. PSA with Eolys: the additive tank must also be reset after refilling.']}},
 {id: 'inj', name: 'Injector coding', when: 'After replacing or swapping diesel injectors.', fuel: 'diesel',
  how: {_: ['tool', 'The correction code printed on each injector (PSA C2I/C3I, VW IMA, BMW IMA, Ford QR/IQA, Renault C3I, Hyundai-Kia IQA) must be written into the engine ECU per cylinder. Needs security access: use the ThinkDiag injector coding or the dealer tool.']}},
 {id: 'tpms', name: 'Tyre pressure monitor reset / relearn', when: 'After adjusting pressures, swapping wheels or fitting new sensors.',
  how: {
   psa: ['manual', 'Indirect system (most PSA): inflate to the door-pillar values, then Under-inflation reset in the menu or touchscreen (Driving › Tyre pressure), or hold the button with the tyre symbol. Direct sensors (some 508/5008): sensors relearn after driving 10–20 minutes.'],
   vw: ['manual', 'Indirect (most Golf/Polo/Octavia): set pressures, then press the SET button or Settings › Tyres › SET in the cluster menu. Direct sensors (some Passat/Touareg/Audi): new sensors relearn while driving or need a tool.'],
   kia: ['tool', 'Direct sensors: new or swapped sensors usually relearn after 10–20 minutes driving; some models need the sensor IDs written to the BCM/TPMS unit (7A0) with a tool.'],
   bmw: ['manual', 'RPA/indirect: iDrive › Vehicle info › Tyre pressure › Reset, then drive. RDC direct sensors: relearn automatically after a few minutes driving.'],
   renault: ['manual', 'Indirect (Clio IV/V, Captur): inflate, then Vehicle › Tyre pressure › Calibrate (or the reset button). Direct sensors: drive a few minutes above 20 km/h to relearn; new sensors may need a tool.'],
   ford: ['manual', 'Indirect (DDS, Fiesta/Focus/Kuga Europe): set pressures, then Settings › Tyre monitor › Reset. Direct sensors (US-style): sensor training with a TPMS tool.']}},
 {id: 'gear', name: 'Gearbox adaptation reset / clutch learning', when: 'After a gearbox service, clutch or mechatronic work, harsh shifts.',
  how: {_: ['tool', 'Reset learned values and run the adaptation with a tool (VW DSG basic settings, PSA EAT6/EAT8/ETG/AL4, Ford Powershift clutch learning, Renault EDC, Hyundai-Kia DCT learning, BMW ZF 8HP adaptation reset). Many boxes then relearn while driving gently.']}},
 {id: 'abs', name: 'ABS pump bleeding', when: 'After replacing the ABS unit or if air entered the hydraulic unit.',
  how: {_: ['tool', 'Normal brake bleeding does not need a tool. If air got into the ABS unit, a tool must cycle the ABS valves and pump (ThinkDiag ABS bleeding or dealer tool).']}},
 {id: 'adblue', name: 'AdBlue / SCR system reset', when: 'After replacing the AdBlue pump, tank or NOx sensor, or a countdown that does not stop.', fuel: 'diesel',
  how: {_: ['tool', 'Reset the SCR learned values with a tool after repair. Refilling only needs at least 5 L and ignition on for 30 s; the countdown clears after the system checks the fluid.']}},
 {id: 'light', name: 'Headlight levelling calibration', when: 'After suspension work or replacing a headlamp or ride-height sensor (xenon/LED).',
  how: {_: ['tool', 'Set the zero position with a tool on level ground at the correct ride height (VW 55, PSA AFS, BMW FRM/AHL, Ford HCM).']}},
 {id: 'win', name: 'One-touch window and sunroof initialisation', when: 'After a battery disconnect, when auto-up stops working.',
  how: {_: ['manual', 'For each window: hold the switch up until the window is closed and keep holding 3–5 s; then press down to fully open and hold 3–5 s; then close again. Sunroof: hold the switch closed for about 10 s after it closes until it moves slightly.']}},
 {id: 'adapt', name: 'Engine adaptation reset (fuel trims)', when: 'After fixing an air leak, MAF, injector or sensor so the engine relearns from scratch.', fuel: 'ice',
  how: {_: ['app', 'This app: Tests tab › Reset engine adaptations (OBD mode 04). Clears engine codes, freeze-frame data, fuel trims and readiness monitors. Then drive normally; readiness completes in 1–3 drive cycles.']}},
 {id: 'key', name: 'Key programming / immobiliser', when: 'Adding or replacing keys.',
  how: {_: ['tool', 'Needs security access (PIN or online) and often module EEPROM work. Use a locksmith or the dealer; not something an OBD reader app should do.']}}
];

/* In-app tests, linked from the Service tab. */
const TESTS = [
 ['readiness', 'Readiness monitors', 'Shows which emissions self-tests have finished (needed for an inspection).'],
 ['freeze', 'Freeze frame', 'Engine conditions recorded when the first engine code was stored.'],
 ['info', 'ECU and vehicle info', 'VIN, calibration ids and ECU name from OBD mode 09.'],
 ['trim', 'Fuel trim test', 'Compares fuel trims at idle and at 2,500 rpm to tell an air leak from a fuel delivery or MAF problem.'],
 ['crank', 'Cranking and charging test', 'Samples battery voltage quickly while you start the engine.'],
 ['accel', 'Acceleration timer', '0–100 km/h and 80–120 km/h from the speed signal.'],
 ['adapt', 'Reset engine adaptations', 'OBD mode 04: clears engine codes, fuel trims and readiness.']
];

/* K-line (ISO 14230) addresses to try in "Find all modules", likely ones first (SAE J2178 ranges),
   then the rest of the address space. */
const KRANGES = [[0x10, 0x17, 'engine'], [0x18, 0x1F, 'gearbox'], [0x20, 0x27, 'drivetrain / 4WD'], [0x28, 0x2F, 'brakes / ABS'],
 [0x30, 0x37, 'steering'], [0x38, 0x3F, 'suspension'], [0x40, 0x57, 'body'], [0x58, 0x5F, 'restraints / airbag'],
 [0x60, 0x6F, 'cluster / driver info'], [0x70, 0x7F, 'lighting'], [0x80, 0x97, 'audio / communication'], [0x98, 0x9F, 'climate'],
 [0xA0, 0xBF, 'convenience'], [0xC0, 0xC7, 'security / immobiliser']];
const krange = a => (KRANGES.find(([lo, hi]) => a >= lo && a <= hi) || [0, 0, 'other'])[2];
function kcandidates(all) {
 const first = [0x58, 0x59, 0x5A, 0x28, 0x29, 0x2A, 0x18, 0x19, 0x20, 0x21, 0x10, 0x11, 0xC0, 0xC1, 0x40, 0x41, 0x60, 0x61, 0x98, 0x30];
 const out = [...first];
 for (const [lo, hi] of KRANGES) for (let a = lo; a <= hi; a++) if (!out.includes(a)) out.push(a);
 if (all) for (let a = 1; a < 0xF0; a++) if (!out.includes(a) && a !== 0x33) out.push(a);
 return out;
}

/* 5-baud init is slow (about 3 s an address): only the ranges where airbag, ABS and gearbox units sit */
function kslow() {
 const out = [];
 for (const [lo, hi] of [[0x50, 0x5F], [0x28, 0x2F], [0x18, 0x1F], [0x20, 0x27], [0x15, 0x17]]) for (let a = lo; a <= hi; a++) out.push(a);
 return out;
}

return {BRANDS, MODELS, SERVICES, TESTS, candidates, kcandidates, krange, kslow};
})();
