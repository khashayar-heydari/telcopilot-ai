// Read-only answers for topics outside the demo's account tools.
const refer=' Velg «Opprett sak» for å prøve oppfølging i demoen.'
const topics:[RegExp,string][]=[
  [/mistet.*(?:telefon|mobil|sim)|stjålet|sperr.*sim|frastjålet/,
    'Jeg kan ikke sperre SIM-kort her. Kontakt mobiloperatøren din direkte så snart som mulig for å sperre det. En demosak sperrer ingenting.'],
  [/puk|pin.?kod/,'Jeg har ikke tilgang til PIN eller PUK. Bruk operatørens innloggede kundeside eller kontakt kundeservice. Ikke send koder i chatten.'],
  [/glemt.*passord|tilbakestill.*passord|nytt passord/,'Jeg kan ikke endre passord her. Velg «Glemt passord» på operatørens innloggingsside eller kontakt kundeservice.'],
  [/åpningstid|åpent|stenger dere|åpner dere/,'Jeg har ikke åpningstidene til kundeservice. Sjekk kontaktsiden hos operatøren.'],
  [/adresse|endre.*(?:nummer|navn)|bytte.*telefonnummer/,'Jeg kan ikke endre kontaktopplysninger eller telefonnummer her. Bruk operatørens innloggede kundeside eller kontakt kundeservice.'],
  [/dobbelt|to ganger|trukket to|refusjon/,'Jeg kan ikke kontrollere banktrekk eller refundere beløp. Be kundeservice undersøke om samme faktura er belastet to ganger.'+refer],
  [/utsett|betalingsfrist|betalingsavtale|dele opp|delbetal|avdrag/,'Jeg kan ikke flytte betalingsfristen eller dele opp en faktura. Kontakt kundeservice før forfall.'+refer],
  [/forfall|forfaller|når må jeg betale/,'Demofakturaene viser ikke forfallsdato. Se betalingsfristen på originalfakturaen.'],
  [/er .*betalt|har jeg betalt.*(?:faktura|regning)|betaling.*registrert|fått pengene|ubetalt|betalt\s*\?/,'Jeg ser fakturabeløp, men ikke betalingsstatus. Sjekk transaksjonen i nettbanken eller kontakt kundeservice.'],
  [/purre|inkasso|gebyr/,'Jeg ser ikke noe slikt gebyr i demofakturaene. Kundeservice må kontrollere grunnlaget for kravet.'+refer],
  [/avtale.?giro|\be-?faktura/,'Demoen har ingen bankkobling. Se etter AvtaleGiro eller eFaktura i nettbanken, eller kontakt banken for hjelp med aktivering.'],
  [/\bkid\b/,'Jeg har ikke KID-nummeret her. Se betalingsinformasjonen på originalfakturaen.'],
  [/kopi|send.*(?:faktura|regning)|pdf/,'Jeg kan ikke sende eller laste ned fakturakopier. Be kundeservice om en kopi.'+refer],
  [/ferg|ferj|cruise|til sjøs|satellitt|ombord|om bord/,'Jeg kan ikke bekrefte dekning eller pris om bord. EU-vilkårene i demoen dekker ikke nødvendigvis skipets nett. Sjekk pris med operatøren.'],
  [/ring.*(?:til\b|fra\b|utland)|utenlands.*samtal/,'Vilkårene beskriver mobildata på reise. Samtalepriser til utlandet er ikke oppgitt. Sjekk prislisten hos operatøren.'],
  [/roaming.*(?:på|aktivere)|(?:slå\w*|aktivere|skru\w*|innstilling).*roaming/,'Se etter dataroaming under mobilnett i innstillingene på telefonen. Menynavnet avhenger av telefonmodellen.'],
  [/fysisk.*sim|ekstra.*sim|tvilling|smartklokk|apple watch|multi.?sim/,'Vilkårene oppgir ikke pris eller støtte for fysisk SIM, ekstra SIM eller klokke. Kundeservice kan avklare dette.'+refer],
  [/flytt.*sim|sim.*ny (?:telefon|mobil)|aktiver.*sim|sim.*(?:virker ikke|feil)/,'Jeg kan ikke flytte eller aktivere SIM her. Kontakt kundeservice for hjelp med overføring eller aktivering.'+refer],
  [/beholde.*nummer|nummerportering|flytt.*nummer/,'Demoen støtter ikke nummerflytting. Kontakt den nye operatøren om å beholde nummeret.'],
  [/driftsproblem|driftsmeld|nedetid|nettet nede|nettfeil/,'Jeg har ikke tilgang til driftsstatus i sanntid. Se operatørens driftsmeldinger for området ditt.'],
  [/dekning|dårlig signal|[45]g\b|(?:data|nett|sms|internett).*(?:virker ikke|fungerer ikke|feil|problem|treg)|ikke.*(?:send.*sms|surfe|nett|motta sms)/,
    'Prøv å slå flymodus på og av, og start telefonen på nytt. Sjekk operatørens driftsmeldinger. Hvis problemet fortsetter, kontakt kundeservice.'],
  [/samtaler|sms inkludert|fri tale|ringeminutter/,'Demoen oppgir bare datamengde og pris. Jeg kan ikke bekrefte om tale og SMS er inkludert.'],
  [/familie|dele.*data|gi bort.*data/,'Familieabonnement og datadeling er ikke oppført i demoen. Spør kundeservice om mulighetene.'],
  [/student|honnør|rabatt|kampanje/,'Det er ikke oppgitt rabatter i demoprisene. Spør kundeservice om aktuelle tilbud.'],
  [/kontantkort/,'Kontantkort er ikke oppført i demoen. Her kan du sammenligne fire månedsabonnementer.'],
  [/hastighet|strup|fart.*tom/,'Vilkårene oppgir ikke hastigheten etter at data er brukt opp. Sjekk dette med kundeservice.'],
  [/ekstra data|påfyll|fylle på|kjøp.*datapakke/,'Jeg kan ikke selge ekstra data her. Sjekk påfyll i operatørens app eller kontakt kundeservice.']
]
export function help(text:string){
  return topics.find(([pattern])=>pattern.test(text))?.[1]
}
