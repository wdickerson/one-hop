// Curated IATA codes for scheduled passenger airlines, including regional and
// leisure carriers. This is a low-frequency exception list, not proof a route
// is bookable. Check additions and reassignments at https://www.iata.org/en/publications/directories/code-search/.
const codesByRegion = {
  // Air Canada and its regional partners, WestJet, Porter, Flair, northern carriers.
  Canada: 'AC RV QK WS WR PD F8 TS PB 5T 3H 8P 4N 7F MO YN',
  // Mainline, low-cost, regional affiliates, Essential Air Service, Alaska and Hawaii.
  UnitedStates: 'AA AS B6 DL F9 G4 HA NK SY UA WN MX XP 3M 9X 9K KG LF 8E GV C5 G7 MQ OH OO PT QX YV YX',
  // Aeroméxico, Volaris, Viva, Copa, Avianca and regional/Caribbean carriers.
  MexicoCentralAmericaCaribbean: 'AM VB Y4 YQ VW CM P5 AV TA LR N3 Q6 5U 9N RZ BW JY WM 3S TX SS DO DM KX UP PL',
  // LATAM group, Azul, GOL, Aerolíneas Argentinas, SKY, JetSMART and regional operators.
  SouthAmerica: 'LA JJ LP XL PZ AD G3 AR FO JA H2 H8 2K 9R VE OB 4A WJ 2Z 8J V0 PY',
  // European flag carriers, their regional affiliates, low-cost and island airlines.
  Europe: 'AF KL BA IB LH LX OS SN AZ TP EI SK AY LO OU JU A3 OA BT RO FB KM CY LG FI RC WF NT PM SP 2L EN EW 4Y CL WK XK V7 VY TO HV FR RK U2 EC DS W4 W6 W9 LS BY DE X3 NO DY D8 2W UX I2 E9 A5 T7 CE LM SI GR WX A2 H4 5F 3F PS PQ U5 J2 A9 PC TK VF XQ XC U6 S7 SU DP FV N4 Y7 UT EO IO WZ R3 7R I8 5N U9 BF',
  // Gulf, Levant, Türkiye-adjacent and Central Asian scheduled carriers.
  MiddleEastCentralAsia: 'EK EY QR GF WY SV F3 XY FZ G9 3L J9 KU OV RJ ME LY IZ 6H IA IF IR W5 EP B9 KC FS DV HY HH UZ SZ T5 YK',
  // African flag carriers, regional operators and low-cost airlines.
  Africa: 'ET KQ WB MS SM E5 AT 3O TU BJ AH 8U LN HC KP HF 2J L6 P4 W3 AW J4 UR TC PW JM SA 4Z FA GE 5Z BP TM DT FN UM UU MK MD HM',
  // South Asian flag, low-cost and regional carriers.
  SouthAsia: 'AI IX 6E SG QP S5 9I PK PA ER PF 9P BG BS VQ UL 8D RA H9 YT U4 S1 KB B3 Q2',
  // East and Southeast Asian airlines, including domestic and regional operators.
  EastSoutheastAsia: 'CA CZ MU HU MF SC ZH FM KN JD GS GJ QW 3U 8L TV PN EU KY G5 NS HO 9C DR AQ DZ JR GX BK GT OQ LT UQ RY GY NX CX HX UO HB CI BR JX IT AE B7 NH JL MM GK BC HD 7G 6J FW EH NU OC JH IJ KE OZ 7C LJ TW BX RS ZE RF YP OM MR JS SQ TR MH FY AK D7 Z9 OD 8B QZ GA QG JT ID IW IU IP IN SJ 5J DG PR 2P Z2 RW TG FD DD SL VZ PG VN VJ QH BL VU K6 KR ZA QV LK UB 8M 7Y 8Y BI',
  // Australian, New Zealand and Pacific scheduled passenger carriers.
  Oceania: 'QF JQ VA ZL QQ TL FC NZ 3C S8 FJ NF IE PX CG TN VT SB ON',
};

export const scheduledPassengerAirlines = new Set(Object.values(codesByRegion).flatMap((codes) => codes.split(' ')));