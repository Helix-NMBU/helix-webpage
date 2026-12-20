import type { GuideArticle, GuideTopic } from "./user-guide";

function article(title: string, introduction: string, steps: string[], result: string, help: string): GuideArticle {
  return { title, introduction, steps, result, help };
}

export const articles: readonly GuideTopic[] = [
  {
    id: "chats", group: "Navigation",
    en: article("Start or reopen a chat", "Members can start a conversation from Home and return to it later.", [
      "Select New chat in the sidebar. Try a prompt such as “Draft a team update” and send it.",
      "Under Chats, select the saved conversation to read the messages or reply.",
      "Open Chat options to rename the thread. Delete chat permanently removes the thread and its messages after confirmation.",
    ], "Sending the first message adds the chat to the sidebar.", "If a message fails to save, check your connection and retry in the same thread."),
    nb: article("Start eller åpne en samtale", "Medlemmer kan starte en samtale på startsiden og fortsette senere.", [
      "Velg Ny samtale i sidepanelet. Prøv for eksempel å sende «Lag en oppdatering til teamet».",
      "Velg en lagret samtale under Samtaler for å lese meldingene eller svare.",
      "Åpne Samtalevalg for å endre navnet. Slett samtale fjerner samtalen og meldingene permanent når du bekrefter.",
    ], "Samtalen vises i sidepanelet når du sender den første meldingen.", "Hvis meldingen ikke ble lagret, sjekk tilkoblingen og prøv igjen i samme samtale."),
  },
  {
    id: "calendar", group: "Navigation", feature: "calendar",
    en: article("Use Google Calendar", "Calendar shows your primary Google calendar.", [
      "Open Calendar below Home and connect your Helix Google account.",
      "Choose a day to see its schedule. Select New event or open an event to edit it.",
    ], "Saved changes appear in Google Calendar.", "Refresh the calendar or reconnect if access expires."),
    nb: article("Bruk Google Kalender", "Kalender viser hovedkalenderen din fra Google.", [
      "Åpne Kalender under Hjem og koble til Google-kontoen din for Helix.",
      "Velg en dag for å se planen. Velg New event eller åpne en avtale for å redigere den.",
    ], "Lagrede endringer vises i Google Kalender.", "Oppdater kalenderen eller koble til på nytt hvis tilgangen utløper."),
  },
  {
    id: "inbox", group: "Navigation", feature: "inbox",
    en: article("Connect Gmail and use Inbox", "Members with a Gmail account can read and send email in Helix.", [
      "Open Inbox and select Connect Gmail account. Choose the intended Google account and review the permissions.",
      "Choose a folder such as Starred, Drafts, Sent or Archive. Search for a sender or filter for unread messages.",
      "Open a message to Reply or Forward. For a separate email, choose New message, check the recipients, add a subject and message, then send.",
    ], "Look in Sent for the outgoing email.", "If mail stops loading, check the Gmail connection in Settings and use Open Inbox. Check Sent before retrying a send."),
    nb: article("Koble til Gmail og bruk innboksen", "Medlemmer med Gmail kan lese og sende e-post i Helix.", [
      "Åpne Innboks og velg Connect Gmail account. Velg riktig Google-konto og se gjennom tillatelsene.",
      "Velg en mappe som Starred, Drafts, Sent eller Archive. Søk etter avsenderen eller vis bare uleste meldinger.",
      "Åpne en melding for å svare med Reply eller videresende med Forward. Velg New message for en ny e-post, sjekk mottakerne, skriv emne og melding og send.",
    ], "Du finner den sendte meldingen under Sent.", "Hvis e-posten ikke lastes inn, sjekk Gmail-tilkoblingen i Innstillinger og velg Åpne Innboks. Sjekk Sent før du sender på nytt."),
  },
  {
    id: "sidebar", group: "Navigation",
    en: article("Favorite members and reorder spaces", "Personalize your sidebar with people and spaces you use often.", [
      "Open Members, select a member and use the star to add them to Favorites. Select the star again to remove them.",
      "Under Your spaces, drag a space into place or press Tab until the space name has focus, then use Alt with the up or down arrow.",
    ], "Your shortcuts and order change without changing anyone’s access.", "If a space is missing, check your department membership before trying to reorder it."),
    nb: article("Velg favoritter og flytt områder", "Tilpass sidepanelet med personer og områder du bruker ofte.", [
      "Åpne Members, velg et medlem og bruk stjernen for å legge til personen i Favorites. Velg stjernen igjen for å fjerne personen.",
      "Dra et område på plass under Your spaces, eller bruk Tab for å gå til navnet på området og trykk Alt sammen med pil opp eller ned.",
    ], "Snarveiene og rekkefølgen endres uten at det påvirker tilgangen.", "Mangler du et område, sjekk avdelingstilhørigheten din før du prøver å flytte det."),
  },
  {
    id: "tasks", group: "Work", feature: "projects",
    en: article("Find tasks and update status", "Check personal assignments or work shared with your department.", [
      "Open Tasks for your work or choose Tasks under a department in Your spaces.",
      "If you manage a project or lead one of its departments, choose New task in My tasks. Select From email to paste an excerpt you can share with the project. Review the proposed text, project, assignees and deadline before creating the task.",
      "Open a task in List or Board to check the assignee, due date and project.",
      "For an assigned task you can edit, change its status to In progress or Done. If you choose Blocked, explain what you need to continue.",
    ], "The task shows the new status in the list and on the personal or department board.", "Clear filters if a task disappears. Viewers can only read tasks. Ask the project owner to check your assignment and department access."),
    nb: article("Finn oppgaver og oppdater status", "Se egne oppgaver eller arbeidet i avdelingen din.", [
      "Åpne Tasks for egne oppgaver, eller velg Tasks under en avdeling i Your spaces.",
      "Hvis du kan administrere et prosjekt eller leder en av avdelingene i det, velg New task i My tasks. Velg From email for å lime inn et utdrag du kan dele med prosjektet. Sjekk teksten, prosjektet, hvem som får oppgaven og fristen før du oppretter den.",
      "Åpne en oppgave i List eller Board for å sjekke ansvarlig, frist og prosjekt.",
      "På en tildelt oppgave du kan endre, velg In progress når du starter eller Done når du er ferdig. Velger du Blocked, forklar hva du trenger for å komme videre.",
    ], "Den nye statusen vises i listen og på tavlen for deg eller avdelingen.", "Fjern filtre hvis oppgaven forsvinner. Med lesetilgang kan du bare se oppgavene. Be prosjektlederen sjekke tildelingen og avdelingstilgangen."),
  },
  {
    id: "projects", group: "Work", feature: "projects",
    en: article("Explore projects and milestones", "See the scope and timing of projects you can access.", [
      "Open Projects for the full list or choose Projects under one department.",
      "Edit project fields in the row, drag cards between Board columns or switch to Timeline to compare dates.",
      "Select a project and open Tasks. List and Board show the same tasks. Select a milestone to filter both layouts. Collapse a list group by selecting its heading.",
      "Check Budget for costs and Activity for status changes.",
    ], "The detail view connects each project to its work and deadlines.", "Clear filters and check the season and department if a project is missing."),
    nb: article("Finn prosjekter og milepæler", "Se omfang og tidsplan for prosjektene du har tilgang til.", [
      "Åpne Projects for hele listen eller velg Projects under en avdeling.",
      "Rediger felter i raden, dra kort mellom kolonner på tavlen eller bytt til tidslinjen for å sammenligne datoer.",
      "Velg et prosjekt og åpne Tasks. List og Board viser de samme oppgavene. Velg en milepæl for å filtrere begge visningene. Velg en gruppeoverskrift for å skjule oppgavene.",
      "Åpne Budget for kostnader og Activity for statusendringer.",
    ], "Prosjektvisningen samler arbeidet og fristene for prosjektet.", "Fjern filtre og sjekk sesong og avdeling hvis du savner et prosjekt."),
  },
  {
    id: "planning", group: "Work", feature: "planning",
    en: article("Plan a project and assign tasks", "Department leads and project managers can plan work within their scope.", [
      "In Projects, select New project. Enter a name, choose the department and dates, then select Create project.",
      "Open the project. Select the plus (+) beside Milestones, enter a title and due date and choose Create milestone.",
      "Open Tasks, switch to List under Project task filters and view and select New task.",
      "Enter a title, select the milestone, assignee and due date and choose Backlog for future work or Todo for work ready to start. Select Create task.",
    ], "The task appears in the project’s task list. You can also find it on the department’s Tasks board.", "If you cannot select a milestone, create one in the same project before adding the task."),
    nb: article("Planlegg et prosjekt og fordel oppgaver", "Avdelingsledere og prosjektansvarlige kan planlegge arbeid på sine områder.", [
      "Velg New project i Projects. Skriv navn, velg avdeling og datoer og velg Create project.",
      "Åpne prosjektet og velg plusstegnet (+) ved Milestones. Skriv inn tittel og frist og velg Create milestone.",
      "Åpne Tasks, velg List under Project task filters and view og deretter New task.",
      "Skriv tittel og velg milepæl, ansvarlig og frist. Bruk Backlog for senere arbeid eller Todo for oppgaver som kan startes nå. Velg Create task.",
    ], "Du finner oppgaven i oppgavelisten for prosjektet og på tavlen under Tasks i avdelingen.", "Hvis du ikke kan velge en milepæl, opprett en i samme prosjekt før du legger til oppgaven."),
  },
  {
    id: "season", group: "Work", feature: "projects",
    en: article("Read the season overview", "Follow progress across projects in the current season.", [
      "Open Season Overview and locate the current phase on the schedule.",
      "Compare project progress with the phase dates. Check the remaining tasks, including work in Backlog.",
    ], "You can see which work is still open before the next phase.", "If progress looks low, check for work that has not started and confirm the selected project scope."),
    nb: article("Les sesongoversikten", "Følg fremdriften i prosjektene denne sesongen.", [
      "Åpne Season Overview og finn gjeldende fase i tidsplanen.",
      "Sammenlign fremdriften med datoene for fasen. Se hvilke oppgaver som gjenstår, også i Backlog.",
    ], "Du ser hvilket arbeid som gjenstår før neste fase.", "Hvis fremdriften virker lav, se etter arbeid som ikke har startet og sjekk hvilke prosjekter som er med."),
  },
  {
    id: "schedule", group: "Work", feature: "schedule",
    en: article("Edit the season schedule", "Members with schedule permissions can update the shared phases.", [
      "Open Season Overview, then Schedule actions and Edit schedule.",
      "Select a phase, update its dates and status and choose Save schedule.",
    ], "The overview displays the revised schedule for the season.", "To change the start of Test, adjust Car Unveiling in the Construction phase."),
    nb: article("Rediger sesongplanen", "Medlemmer med redigeringstilgang kan endre fasene i sesongplanen.", [
      "Åpne Season Overview og velg Schedule actions og deretter Edit schedule.",
      "Velg en fase, oppdater datoer og status og velg Save schedule.",
    ], "Sesongoversikten viser den oppdaterte planen.", "For å endre starten på Test må du justere Car Unveiling i fasen Construction."),
  },
  {
    id: "vehicles", group: "Work", feature: "vehicles",
    en: article("Maintain vehicle systems", "Catalog managers can organize systems and assign responsibility.", [
      "Open Vehicle systems under Management. Select a system to inspect its subsystems and linked projects.",
      "Edit a subsystem. If Responsible people is available, select the responsible members and save the change.",
    ], "The catalog shows who is responsible for the selected subsystem.", "Before creating a system, check whether it already exists under another name or parent."),
    nb: article("Vedlikehold kjøretøysystemer", "Medlemmer med katalogtilgang kan organisere systemer og fordele ansvar.", [
      "Åpne Vehicle systems under Management. Velg et system for å se delsystemer og tilknyttede prosjekter.",
      "Rediger et delsystem. Hvis du ser Responsible people, velg ansvarlige medlemmer og lagre endringen.",
    ], "Katalogen viser hvem som har ansvar for det valgte delsystemet.", "Før du oppretter et system, sjekk om det allerede ligger under et annet navn eller system."),
  },
  {
    id: "members", group: "People",
    en: article("Find members and open profiles", "Search the member directory and adjust the list to suit your work.", [
      "Open Members and search for a name or assigned Helix position. Use Add filter to narrow the list by access role (Admin or Member).",
      "Open Display options to change grouping, order or columns. Scroll inside the list to reach the last row.",
      "Select a member to see their profile. Check their assigned and created tasks or projects.",
    ], "The profile shows the member’s work that you have access to.", "If the list is empty, clear the search and remove filters one at a time."),
    nb: article("Finn medlemmer og åpne profiler", "Søk i medlemslisten og tilpass visningen.", [
      "Åpne Members og søk etter navn eller verv i Helix. Bruk Add filter for å avgrense listen etter tilgangsrolle (Admin eller Member).",
      "Åpne Display options for å endre gruppering, rekkefølge eller kolonner. Rull inne i listen for å nå siste rad.",
      "Velg et medlem for å åpne profilen. Se prosjekter og oppgaver som personen har fått tildelt eller opprettet.",
    ], "Profilen viser det du har tilgang til av medlemmets arbeid.", "Hvis listen er tom, tøm søkefeltet og fjern ett filter om gangen."),
  },
  {
    id: "position", group: "People", feature: "position",
    en: article("Edit an assigned Helix position", "Member administrators can update the position shown in the sidebar.", [
      "In Members, locate the correct person and use the pencil to open Edit member.",
      "In Details, update Assigned Helix Position and select Save member.",
    ], "The person’s sidebar shows the saved position. Changing it does not grant permissions.", "If someone else updated the record, reopen it and check the latest details before saving."),
    nb: article("Endre et medlems verv i Helix", "Medlemsadministratorer kan oppdatere vervet som vises i sidepanelet.", [
      "Finn riktig person i Members og velg blyanten for å åpne Edit member.",
      "Oppdater Assigned Helix Position under Details og velg Save member.",
    ], "Medlemmet ser det lagrede vervet i sidepanelet. Endringen gir ingen nye tilganger.", "Hvis noen andre har gjort endringer, åpne medlemmet på nytt og sjekk opplysningene før du lagrer."),
  },
  {
    id: "departments", group: "People",
    en: article("Check department membership", "Find your departments and see which workspaces you can open.", [
      "Open Departments. Check the departments you have joined first, then compare leads, membership, member counts and active projects.",
      "Select an accessible department. Use Home for an overview and Members for the team. Check the available Documents and Budget sections.",
    ], "The department opens with controls for your access level. Viewers have read-only access.", "If a row is restricted, ask the department lead to check your membership and workspace access."),
    nb: article("Sjekk avdelingstilhørighet", "Finn avdelingene dine og se hvilke arbeidsområder du kan åpne.", [
      "Åpne Avdelinger. Egne avdelinger vises først. Se hvem som leder hver avdeling, egen tilhørighet, antall medlemmer og aktive prosjekter.",
      "Velg en avdeling du har tilgang til. Bruk Home for oversikt og Members for å se teamet. Se etter Documents og Budget hvis de er tilgjengelige.",
    ], "Avdelingen viser valgene du har tilgang til. En Viewer har bare lesetilgang.", "Hvis en rad er låst, be avdelingslederen sjekke medlemskapet og tilgangen til arbeidsområdet."),
  },
  {
    id: "department-settings", group: "People", feature: "planning",
    en: article("Update a department’s home and documents", "Leads and managers can maintain the department description and shared folder.", [
      "In Departments, open a department you manage. On Home, select the description or Add a description, edit the text and choose Save.",
      "In Documents, choose Link shared folder if no folder is connected. In Department settings, paste the Google Drive folder link and choose Save settings.",
    ], "Members can follow the shared folder link from Documents.", "If a member cannot open the folder, check their access in Google Drive. Linking it does not grant access."),
    nb: article("Oppdater avdelingens forside og dokumenter", "Avdelingsledere og prosjektansvarlige kan vedlikeholde avdelingsbeskrivelsen og den delte mappen.", [
      "Åpne en avdeling du leder i Avdelinger. Velg beskrivelsen eller Add a description under Home, rediger teksten og velg Save.",
      "Velg Link shared folder under Documents hvis det ikke finnes en mappe der. Lim inn lenken til Google Disk-mappen i Department settings og velg Save settings.",
    ], "Medlemmer finner lenken til den delte mappen i Documents.", "Hvis noen ikke får åpnet mappen, sjekk tilgangen i Google Disk. Lenken gir ingen ny tilgang."),
  },
  {
    id: "membership", group: "People", feature: "membership",
    en: article("Change department and workspace access", "Access administrators can manage a member’s permissions.", [
      "Open Members, choose Edit member for the right person and open Access.",
      "Under Department access, choose No access, Viewer, Member or Lead for the relevant department.",
      "Check the separate space permissions and select Save access.",
    ], "The saved permissions determine which areas the member can use.", "If saving fails, reopen Access and compare the current grants before making another change."),
    nb: article("Endre tilgang til avdelinger og arbeidsområder", "Tilgangsadministratorer kan styre hva et medlem har tilgang til.", [
      "Åpne Members, velg Edit member for riktig person og åpne Access.",
      "Velg No access, Viewer, Member eller Lead for riktig avdeling under Department access.",
      "Se gjennom de egne tilgangene til arbeidsområdene og velg Save access.",
    ], "De lagrede tilgangene bestemmer hvilke områder medlemmet kan bruke.", "Hvis lagringen mislykkes, åpne Access på nytt og sjekk hva som er lagret før du gjør flere endringer."),
  },
  {
    id: "finance", group: "Finances", feature: "finance",
    en: article("Read income, spending and budgets", "Members with Finance access can compare spending with approved allocations.", [
      "In Finance, open Income & Spend and check the season, income and spending totals.",
      "Open Budgets, choose a department and inspect its projects. Compare approved amounts with purchases charged to each budget.",
    ], "You can see how much of a published allocation remains.", "If figures are missing, check the season and whether the budget has been approved."),
    nb: article("Les inntekter, utgifter og budsjetter", "Medlemmer med tilgang til Finance kan sammenligne forbruk med godkjente beløp.", [
      "Åpne Income & Spend i Finance og sjekk sesong, inntekter og utgifter.",
      "Åpne Budgets, velg en avdeling og se på prosjektene. Sammenlign godkjente beløp med innkjøpene som er ført på hvert budsjett.",
    ], "Du ser hvor mye som gjenstår av et publisert budsjett.", "Hvis tall mangler, sjekk sesongen og om budsjettet er godkjent."),
  },
  {
    id: "balance", group: "Finances", feature: "balance",
    en: article("Update the bank balance", "Finance editors can record a manual balance for a specific date.", [
      "Open Income & Spend under Finance. Find the bank balance and open the balance editor.",
      "Enter the combined account balance in NOK and set the As of date. Check the figures and select Save balance.",
    ], "The overview shows the recorded balance and its date.", "If it looks wrong, check whether the accounts were added together for the same date."),
    nb: article("Oppdater banksaldoen", "Økonomiansvarlige med skrivetilgang kan registrere saldoen på en bestemt dato.", [
      "Åpne Income & Spend under Finance. Finn banksaldoen og åpne redigering.",
      "Skriv inn samlet saldo i NOK og angi dato under As of. Sjekk tallene og velg Save balance.",
    ], "Oversikten viser registrert saldo og dato.", "Hvis saldoen virker feil, sjekk at beløpene for alle kontoene gjelder samme dato."),
  },
  {
    id: "income", group: "Finances", feature: "income",
    en: article("Register income", "Finance members with registration access can record a payment received.", [
      "Open Finance, then Income & Spend. Check existing income for the same payment before selecting Register income.",
      "Enter the category, source, amount and date received. Check the payment method and reference before saving.",
    ], "The payment appears in the income records.", "If the confirmation is missing, search by reference before submitting again."),
    nb: article("Registrer inntekt", "Økonomimedlemmer med registreringstilgang kan føre innbetalinger.", [
      "Åpne Finance og deretter Income & Spend. Sjekk om innbetalingen allerede er registrert før du velger Register income.",
      "Fyll inn kategori, kilde, beløp og mottaksdato. Sjekk betalingsmåte og referanse før du lagrer.",
    ], "Innbetalingen vises blant inntektene.", "Hvis bekreftelsen uteblir, søk på referansen før du prøver igjen."),
  },
  {
    id: "purchases", group: "Finances", feature: "purchases",
    en: article("Register a purchase or unpaid invoice", "Management members can submit a purchase with supporting documents.", [
      "Choose Register a purchase at the bottom right of the workspace. Enter what you bought, the total in NOK including VAT, supplier, purchase date and purpose.",
      "Select the payment method. For Unpaid invoice, enter the due date. If you choose I paid personally, enter your reimbursement details.",
      "Choose Attach receipt or invoice and wait for the upload to finish. The Project and budget section is optional. You can link the purchase later.",
      "Check the amount and choose Register purchase.",
    ], "Keep the purchase reference from the confirmation.", "If the budget entry is missing, check the project and ask the lead whether the budget has been approved."),
    nb: article("Registrer et kjøp eller en ubetalt faktura", "Medlemmer av Management kan registrere innkjøp med bilag.", [
      "Velg Register a purchase nederst til høyre i arbeidsområdet. Oppgi hva du kjøpte, totalbeløp i NOK inkludert merverdiavgift, leverandør, kjøpsdato og formål.",
      "Velg betalingsmåte. For Unpaid invoice oppgir du forfallsdato. Velger du I paid personally, fyller du inn opplysningene for refusjon.",
      "Velg Attach receipt or invoice og vent til bilaget er lastet opp. Det er valgfritt å fylle ut Project and budget. Du kan knytte kjøpet til et prosjekt og en budsjettpost senere.",
      "Sjekk beløpet og velg Register purchase.",
    ], "Ta vare på kjøpsreferansen i bekreftelsen.", "Hvis du savner en budsjettpost, sjekk prosjektet og spør lederen om budsjettet er godkjent."),
  },
  {
    id: "project-budget", group: "Finances", feature: "budgetAuthor",
    en: article("Prepare a project budget", "Project leads can submit proposed costs for department review.", [
      "Open your project in Projects and select Budget. Choose Create budget for a new draft.",
      "Select Add entry, describe the cost, enter the amount and choose Save entry. Repeat for other costs.",
      "Check the total and choose Send to department lead.",
    ], "The proposed costs go to the department lead for review.", "If changes are returned, read the comment, correct the draft and submit it again."),
    nb: article("Sett opp et prosjektbudsjett", "Prosjektledere kan sende kostnadsforslag til avdelingslederen.", [
      "Åpne prosjektet ditt i Projects og velg Budget. Velg Create budget for et nytt utkast.",
      "Velg Add entry, beskriv kostnaden, skriv inn beløpet og velg Save entry. Gjenta for de andre kostnadene.",
      "Sjekk totalbeløpet og velg Send to department lead.",
    ], "Avdelingslederen får kostnadsforslaget til vurdering.", "Hvis utkastet kommer i retur, les kommentaren, rett opp utkastet og send det inn på nytt."),
  },
  {
    id: "department-budget", group: "Finances", feature: "budgetLead",
    en: article("Submit a department budget", "Department leads review project changes before sending a combined budget.", [
      "Open your department in Departments and choose Budget. Check the changes proposed by each project.",
      "Return changes that need correction with a comment. Preview the included projects and total.",
      "When the package is complete, select Send department budget to Finance.",
    ], "Finance receives the department budget for a single decision.", "If the total looks wrong, compare the included proposals with the previously approved allocations."),
    nb: article("Send inn avdelingsbudsjettet", "Avdelingsledere vurderer prosjektendringer før de sender inn et samlet budsjett.", [
      "Åpne avdelingen din i Avdelinger og velg Budget. Sjekk forslagene fra hvert prosjekt.",
      "Send endringer som må rettes i retur med en kommentar. Se over prosjektene som er med og samlet beløp.",
      "Når budsjettet er klart, velg Send department budget to Finance.",
    ], "Økonomiansvarlig får hele avdelingsbudsjettet til behandling.", "Hvis summen virker feil, sammenlign forslagene med tidligere godkjente beløp."),
  },
  {
    id: "approvals", group: "Finances", feature: "head",
    en: article("Decide a department budget", "The Head of Finance approves or declines a whole submission.", [
      "Open Budgets in Finance and select the department with a pending review.",
      "Compare each proposed change with the last approved amount and check the total.",
      "Approve the package or decline it with a comment explaining what must change. Confirm the decision.",
    ], "Approval publishes the new allocations. Declining returns changes to draft and preserves earlier approvals.", "If another reviewer has acted, reopen the department budget and check the current status."),
    nb: article("Avgjør et avdelingsbudsjett", "Økonomilederen godkjenner eller avslår hele innsendelsen.", [
      "Velg Budgets i Finance og åpne avdelingen som venter på vurdering.",
      "Sammenlign forslagene med sist godkjente beløp og sjekk totalsummen.",
      "Godkjenn budsjettet eller avslå med en kommentar om hva som må endres. Bekreft avgjørelsen.",
    ], "Godkjenning publiserer nye beløp. Avslag sender endringene tilbake som utkast og beholder tidligere godkjenninger.", "Hvis noen andre har behandlet saken, åpne avdelingsbudsjettet på nytt og sjekk status."),
  },
  {
    id: "funding", group: "Finances", feature: "head",
    en: article("Track funding applications", "The Head of Finance can connect an application to planned spending.", [
      "Under Finance, select Income & Spend, then Funding applications. Choose Open on the application.",
      "Use Link budget entry to connect an existing cost or Propose purchase for a new need.",
      "When funding is confirmed, choose Record funding award and check the amount before saving.",
    ], "The application shows its linked costs and recorded funding.", "If a commitment is no longer needed, verify the obligation and use its release action."),
    nb: article("Følg opp søknader om støtte", "Økonomilederen kan koble en søknad til planlagte utgifter.", [
      "Velg Income & Spend under Finance og deretter Funding applications. Velg Open på søknaden.",
      "Bruk Link budget entry for en eksisterende kostnad eller Propose purchase for et nytt behov.",
      "Når støtten er bekreftet, velg Record funding award og sjekk beløpet før du lagrer.",
    ], "Søknaden viser tilknyttede kostnader og registrert støtte.", "Hvis en forpliktelse faller bort, sjekk at du har valgt riktig forpliktelse før du frigjør den."),
  },
  {
    id: "sponsor-reviews", group: "Finances", feature: "financeReviews",
    en: article("Review sponsor funding", "Authorized reviewers can reconcile sponsor funding with Finance records.", [
      "Follow the review link to Sponsor funding reviews and open the relevant request.",
      "Compare the sponsor, season and amount with existing records. For a match, choose Link this record.",
      "Check the details before choosing Confirm reviewed funding.",
    ], "The review connects the request to the correct funding record.", "If two records look similar, check the payment reference with Finance before confirming."),
    nb: article("Kontroller sponsormidler", "Godkjente saksbehandlere kan avstemme sponsormidler mot økonomiregistrene.", [
      "Følg lenken til Sponsor funding reviews og åpne riktig forespørsel.",
      "Sammenlign sponsor, sesong og beløp med eksisterende registreringer. Velg Link this record hvis du finner et treff.",
      "Kontroller detaljene før du velger Confirm reviewed funding.",
    ], "Forespørselen knyttes til riktig finansiering.", "Hvis to registreringer ligner, avklar betalingsreferansen med økonomiansvarlig før du bekrefter."),
  },
  {
    id: "directory", group: "Partnerships and recruitment", feature: "directory",
    en: article("Add companies and contacts", "Members with directory access can link people to partner organizations.", [
      "Under Business & Marketing, open Companies and search for the organization before choosing New company.",
      "Edit a field in the table or use the pencil beside a link. Press Enter to save a single line or Escape to cancel. Open Contacts, search for the person and use New contact if needed.",
      "Choose the correct company, check the contact details and save.",
    ], "The contact is linked to the company in the directory.", "If the company is missing, check its spelling and confirm the company record was saved."),
    nb: article("Legg til bedrifter og kontaktpersoner", "Medlemmer med registertilgang kan knytte personer til samarbeidspartnere.", [
      "Åpne Companies under Business & Marketing og søk etter bedriften før du velger New company.",
      "Rediger et felt i tabellen eller bruk blyanten ved siden av en lenke. Trykk Enter for å lagre en linje eller Escape for å avbryte. Åpne Contacts, søk etter personen og bruk New contact ved behov.",
      "Velg riktig bedrift, sjekk kontaktopplysningene og lagre.",
    ], "Kontaktpersonen knyttes til bedriften i registeret.", "Hvis du savner bedriften, sjekk skrivemåten og at bedriften er lagret."),
  },
  {
    id: "pipeline", group: "Partnerships and recruitment", feature: "pipeline",
    en: article("Move a deal or grant through Pipeline", "Pipeline members can follow sponsorship discussions and grant applications.", [
      "Open Pipeline in Business & Marketing. Use the plus in a column to add an opportunity and enter the organization, owner and expected value.",
      "Open the card and update its stage, or drag it to the appropriate column.",
      "For a signed sponsor agreement, confirm Won. For a successful grant, choose Approved.",
    ], "A signed deal goes to follow-up. Invoice and payment dates are recorded separately.", "If a move is blocked, open the card to check required details before trying again."),
    nb: article("Følg opp avtaler og søknader i Pipeline", "Medlemmer med tilgang til Pipeline kan følge sponsordialog og tilskuddssøknader.", [
      "Åpne Pipeline i Business & Marketing. Bruk plusstegnet i en kolonne og fyll inn organisasjon, ansvarlig og forventet verdi.",
      "Endre fase i kortet eller dra det til riktig kolonne.",
      "For en signert sponsoravtale bekrefter du Won. For en innvilget søknad velger du Approved.",
    ], "En signert avtale går videre til oppfølging. Fakturadato og betalingsdato registreres separat.", "Hvis du ikke kan flytte kortet, åpne det og sjekk obligatoriske felt før du prøver igjen."),
  },
  {
    id: "agreements", group: "Partnerships and recruitment", feature: "agreements",
    en: article("Follow partner agreements and deliverables", "Members with agreement access can check commitments after signing.", [
      "Open Partner agreements and select the partner and season. Review the agreed contributions.",
      "Open Deliverables and filter the tasks by status. If you can manage deliverables, update the responsible person and due date.",
      "Check the invoicing task for the dates the invoice was sent and paid.",
    ], "You can distinguish outstanding commitments from completed work.", "Check filters and the agreement season before creating another deliverable."),
    nb: article("Følg opp partneravtaler og leveranser", "Medlemmer med avtaletilgang kan sjekke forpliktelser etter signering.", [
      "Åpne Partner agreements og velg partner og sesong. Se gjennom avtalte bidrag.",
      "Åpne Deliverables og filtrer oppgavene etter status. Har du redigeringstilgang, kan du oppdatere ansvarlig og frist.",
      "Sjekk faktureringsoppgaven for å se når fakturaen ble sendt og betalt.",
    ], "Du ser hvilke forpliktelser som gjenstår og hvilke som er oppfylt.", "Sjekk filtre og sesong før du oppretter en ny leveranse."),
  },
  {
    id: "recruiting", group: "Partnerships and recruitment", feature: "recruiting",
    en: article("Review applications and manage positions", "Recruiters with active access can review applicants and maintain openings.", [
      "Under Management, open Recruiting and choose Applications. Select the relevant season and search for the applicant.",
      "Open the application to review its details. Reject application and Delete application both permanently remove the application and files after confirmation. Only rejection can send an email.",
      "In Open positions, open or create a position. Check the description and visibility before saving.",
    ], "The season shows the updated applications and positions. Visible openings can appear on the public site.", "Use Show hidden and check the season before recreating a missing position."),
    nb: article("Vurder søknader og administrer stillinger", "Medlemmer med aktiv rekrutteringstilgang kan vurdere søkere og vedlikeholde utlysninger.", [
      "Åpne Recruiting under Management og velg Applications. Velg aktuell sesong og søk etter søkeren.",
      "Åpne søknaden for å se opplysningene. Både Reject application og Delete application sletter søknaden og filene permanent når du bekrefter. Bare avslag kan sende e-post.",
      "Åpne eller opprett en stilling under Open positions. Sjekk beskrivelsen og synligheten før du lagrer.",
    ], "Søknader og stillinger oppdateres for sesongen. Synlige utlysninger kan vises på den offentlige nettsiden.", "Velg Show hidden og sjekk sesongen før du oppretter en stilling på nytt."),
  },
  {
    id: "profile", group: "Account and help",
    en: article("Edit your profile and CV", "Members can update their details and prepare a private CV draft.", [
      "Select your name or avatar at the bottom of the sidebar and choose Profile. Use Edit profile to change your details and save.",
      "Choose Setup CV for your first CV or open CV actions and select Edit.",
      "Complete the sections, including education and experience, and save your edits.",
    ], "Your saved draft is available from Profile. New drafts start private.", "If you cannot save, check the highlighted fields in the open section and complete required entries."),
    nb: article("Rediger profil og CV", "Medlemmer kan oppdatere egne opplysninger og lage et privat CV-utkast.", [
      "Velg navnet eller profilbildet ditt nederst i sidepanelet og åpne Profil. Bruk Edit profile for å endre opplysningene dine og lagre.",
      "Velg Setup CV for din første CV eller åpne CV actions og velg Edit.",
      "Fyll ut seksjonene, blant annet utdanning og erfaring, og lagre endringene.",
    ], "Du finner det lagrede utkastet under Profil. Nye utkast er private.", "Hvis du ikke får lagret, sjekk markerte felt i den åpne seksjonen og fyll ut det som mangler."),
  },
  {
    id: "cv-sharing", group: "Account and help",
    en: article("Preview, download and share your CV", "Members with a saved CV control its output language and visibility.", [
      "Open Profile and choose Preview CV. Select the preview language and check the contact details you have chosen to share.",
      "For a PDF, open CV actions, select Download, choose the document language and confirm Download.",
      "Turn on Visible in Talent Directory to publish. Turn it off to withdraw your profile while keeping your draft.",
    ], "The PDF uses your selected language. Downloading a copy does not publish your profile.", "If publication is unavailable, finish the required CV sections and review sharing choices first."),
    nb: article("Forhåndsvis, last ned og del CV-en", "Medlemmer med en lagret CV styrer språk og synlighet for dokumentet.", [
      "Åpne Profil og velg Preview CV. Velg språk for forhåndsvisningen og sjekk hvilke kontaktopplysninger du deler.",
      "Åpne CV actions, velg Download, velg dokumentspråk og bekreft med Download for å laste ned en PDF.",
      "Slå på Visible in Talent Directory for å publisere. Slå av for å trekke profilen tilbake og beholde utkastet.",
    ], "PDF-en bruker språket du valgte. Nedlasting publiserer ikke profilen.", "Hvis du ikke får publisert, fullfør de obligatoriske seksjonene og sjekk delingsvalgene."),
  },
  {
    id: "settings", group: "Account and help",
    en: article("Change the theme and check connections", "Use your account menu for appearance and app settings.", [
      "Open the menu by your name at the bottom of the sidebar. Choose Appearance and select Light or Dark.",
      "Reopen the account menu, select Settings and find App connections.",
      "Choose an available app or model provider and review the permissions before connecting.",
    ], "The theme changes immediately. Connected apps show their current status.", "If a connection action is disabled, it is unavailable for your account. Check the selected account before reconnecting."),
    nb: article("Endre tema og sjekk tilkoblinger", "Du finner utseende og appinnstillinger i kontomenyen.", [
      "Åpne menyen ved navnet ditt nederst i sidepanelet. Velg Utseende og deretter Lyst eller Mørkt.",
      "Åpne kontomenyen igjen, velg Innstillinger og finn App connections.",
      "Velg en tilgjengelig app eller modellleverandør, og sjekk tillatelsene før du kobler til.",
    ], "Temaet endres med en gang. Tilkoblede apper viser gjeldende status.", "En deaktivert tilkoblingsknapp betyr at valget er utilgjengelig for kontoen din. Sjekk kontoen før du kobler til på nytt."),
  },
  {
    id: "feature-toggles", group: "Account and help", feature: "featureToggles",
    en: article("Turn features on or off", "Platform administrators can change which features are available to everyone, including admins.", [
      "Select Feature toggles at the bottom left of the workspace.",
      "Turn a switch on or off. Each change saves automatically.",
      "Turn off Report a bug to pause new bug reports and feature requests. Existing tasks stay unchanged.",
    ], "Disabled features disappear from navigation. Changes take effect for other members when they reload or return to the tab.", "If a change fails, reload to check the saved setting before trying again."),
    nb: article("Slå funksjoner av eller på", "Plattformadministratorer kan endre hvilke funksjoner som er tilgjengelige for alle, også administratorer.", [
      "Velg Funksjonsbrytere nederst til venstre i arbeidsområdet.",
      "Slå en bryter av eller på. Hver endring lagres automatisk.",
      "Slå av Meld fra om en feil for å stoppe nye feilrapporter og funksjonsønsker. Eksisterende oppgaver forblir uendret.",
    ], "Deaktiverte funksjoner forsvinner fra menyen. Andre medlemmer ser endringene når de laster inn siden på nytt eller går tilbake til fanen.", "Hvis en endring mislykkes, last inn siden på nytt for å sjekke innstillingen før du prøver igjen."),
  },
  {
    id: "signature", group: "Account and help", feature: "signature",
    en: article("Update the shared email signature", "Platform administrators can edit the signature used across the workspace.", [
      "From your account menu, open Settings and find Email signature.",
      "Review the shared text, links and layout. Check the preview and whether the signature is enabled before choosing Save signature.",
    ], "An enabled signature is included in new messages, replies and forwards.", "Use Reload saved signature to discard unsaved edits and check the latest shared version."),
    nb: article("Oppdater felles e-postsignatur", "Plattformadministratorer kan redigere signaturen som brukes i hele arbeidsområdet.", [
      "Åpne Innstillinger i kontomenyen og finn Email signature.",
      "Gå gjennom tekst, lenker og oppsett. Sjekk forhåndsvisningen og om signaturen er aktivert før du velger Save signature.",
    ], "En aktiv signatur følger med i nye meldinger, svar og videresendinger.", "Velg Reload saved signature for å forkaste ulagrede endringer og hente siste lagrede versjon."),
  },
  {
    id: "guide", group: "Account and help",
    en: article("Find and share a guide topic", "Members can search the User Guide in their chosen interface language.", [
      "Open User Guide in the sidebar. Browse a section or search for a few words, such as “workspace language”.",
      "Open a topic. Copy the address from your browser to share that specific page.",
    ], "Members opening the link see the topic in their own language if they have access.", "Choose Clear search to remove a query, or All topics to recover from an unavailable link."),
    nb: article("Finn og del et emne i veiledningen", "Medlemmer kan søke i brukerveiledningen på språket de har valgt.", [
      "Åpne Brukerveiledning i sidepanelet. Bla i en kategori eller søk etter noen ord, for eksempel «bytt språk».",
      "Åpne et emne. Kopier adressen fra nettleseren for å dele akkurat denne siden.",
    ], "Medlemmer som åpner lenken, ser emnet på sitt eget språk hvis de har tilgang.", "Velg Tøm søket for å fjerne søkeordene eller Alle emner hvis en lenke er utilgjengelig."),
  },
  {
    id: "feedback", group: "Account and help", feature: "feedback",
    en: article("Report a bug or request a feature", "Members can send feedback to the Software & Autonomous backlog.", [
      "Select Report a bug in the sidebar. Under Report type, choose Bug or Feature request.",
      "Enter a short Title. In Description, explain the steps, expected result and actual result for a bug, or describe the problem and proposed change for a feature.",
      "Remove sensitive information. Anyone with project access can see your name and report. Choose Submit report.",
    ], "The form closes when your report reaches Backlog. Reporting gives you no extra project access.", "If delivery is uncertain, use Retry submission on the same report to avoid duplicate tasks."),
    nb: article("Meld fra om en feil eller foreslå en funksjon", "Medlemmer kan sende tilbakemeldinger til Software & Autonomous.", [
      "Velg Meld fra om en feil i sidepanelet. Velg Feil eller Funksjonsønske under Type tilbakemelding.",
      "Skriv en kort tittel. Under Beskrivelse forklarer du hva du gjorde, hva du forventet og hva som skjedde. For et funksjonsønske beskriver du problemet og endringen du ønsker.",
      "Fjern sensitive opplysninger. Alle med prosjekttilgang kan se navnet ditt og tilbakemeldingen. Velg Send inn.",
    ], "Skjemaet lukkes når rapporten når Backlog. Du får ingen ekstra prosjekttilgang.", "Hvis du er usikker på om meldingen kom frem, velg Prøv å sende på nytt i samme skjema for å unngå duplikater."),
  },
];
