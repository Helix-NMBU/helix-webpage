import type { GuideArticle, GuideTopic } from "./user-guide";

function article(title: string, introduction: string, steps: string[], result: string, help: string): GuideArticle {
  return { title, introduction, steps, result, help };
}

export const articles: readonly GuideTopic[] = [
  {
    id: "home", group: "Navigation",
    links: [{ label: "Home", to: "/" }],
    en: article("See what needs you on Home", "Home shows the work and events that matter most to you now.", [
      "The calendar marks each day with a dot for an event and a ring for a task due. Select a day to see its events and tasks. Select it again to return to your upcoming events.",
      "Under Needs your attention, find your overdue tasks, partner agreements to renew and any requests or approvals you can act on. Select a row to open it.",
      "Under My tasks, see your next tasks by due date. Select the title My tasks for the complete list.",
      "Upcoming events shows your next events from Google Calendar, if Calendar is on. Select its title to add or edit an event.",
    ], "Home updates when you return to the page. An item leaves the list when the work is done.", "Sections depend on your access. If a section does not load, select Try again."),
    nb: article("Se hva som trenger deg på Hjem", "Hjem viser arbeidet og avtalene som er viktigst for deg nå.", [
      "Kalenderen markerer dagene med en prikk for avtaler og en ring for oppgavefrister. Velg en dag for å se avtalene og oppgavene. Velg den igjen for å gå tilbake til kommende avtaler.",
      "Under Trenger oppfølging finner du forfalte oppgaver, partneravtaler som bør fornyes, og forespørsler eller godkjenninger du kan behandle. Velg en rad for å åpne den.",
      "Under Mine oppgaver ser du de neste oppgavene etter frist. Velg tittelen Mine oppgaver for å se hele listen.",
      "Kommende avtaler viser de neste avtalene dine fra Google Kalender hvis Kalender er slått på. Velg tittelen for å legge til eller endre en avtale.",
    ], "Hjem oppdateres når du kommer tilbake til siden. Et punkt forsvinner når arbeidet er gjort.", "Hvilke deler du ser, avhenger av tilgangen din. Velg Prøv igjen hvis en del ikke lastes inn."),
  },
  {
    id: "chats", group: "Navigation",
    links: [{ label: "New chat", to: "/chats" }],
    en: article("Start or reopen a chat", "Members can start a conversation from any page and return to it later.", [
      "Select New chat in the sidebar. Try a prompt such as “Draft a team update” and send it.",
      "Under Chats, select the saved conversation to read the messages or reply.",
      "Open Chat options to rename the thread. Delete chat permanently removes the thread and its messages after confirmation.",
    ], "Sending the first message adds the chat to the sidebar.", "If a message fails to save, check your connection and retry in the same thread."),
    nb: article("Start eller åpne en samtale", "Medlemmer kan starte en samtale fra alle sider og fortsette senere.", [
      "Velg Ny samtale i sidepanelet. Prøv for eksempel å sende «Lag en oppdatering til teamet».",
      "Velg en lagret samtale under Samtaler for å lese meldingene eller svare.",
      "Åpne Samtalevalg for å endre navnet. Slett samtale fjerner samtalen og meldingene permanent når du bekrefter.",
    ], "Samtalen vises i sidepanelet når du sender den første meldingen.", "Hvis meldingen ikke ble lagret, sjekk tilkoblingen og prøv igjen i samme samtale."),
  },
  {
    id: "calendar", group: "Navigation", feature: "calendar",
    links: [{ label: "Calendar", to: "/calendar" }],
    en: article("Use Google Calendar", "Calendar shows your primary Google calendar.", [
      "Open Calendar below Home and connect your Helix Google account.",
      "Choose a day to see its schedule. Double-click a day, or select New event, to add an event. Select an event to edit it.",
      "Select Week to see the hours of each day. Double-click an hour to add an event at that time. Your choice of Month or Week is remembered.",
      "Turn on Google Meet to add a video call, and add guests by email. Google emails them the invitation. Select Join when the meeting starts.",
      "Select an invitation to see who is invited and to accept, answer maybe or decline. For a repeating event, your answer applies to that occurrence.",
    ], "Saved changes appear in Google Calendar.", "Refresh the calendar or reconnect if access expires."),
    nb: article("Bruk Google Kalender", "Kalender viser hovedkalenderen din fra Google.", [
      "Åpne Kalender under Hjem og koble til Google-kontoen din for Helix.",
      "Velg en dag for å se planen. Dobbeltklikk på en dag, eller velg Ny avtale, for å legge til en avtale. Velg en avtale for å redigere den.",
      "Velg Uke for å se timene i hver dag. Dobbeltklikk på et klokkeslett for å legge til en avtale da. Valget mellom Måned og Uke blir husket.",
      "Slå på Google Meet for å legge til en videosamtale, og legg til gjester med e-post. Google sender dem invitasjonen. Velg Bli med når møtet starter.",
      "Velg en invitasjon for å se hvem som er invitert, og for å akseptere, svare kanskje eller avslå. For en gjentakende avtale gjelder svaret bare den ene gangen.",
    ], "Lagrede endringer vises i Google Kalender.", "Oppdater kalenderen eller koble til på nytt hvis tilgangen utløper."),
  },
  {
    id: "inbox", group: "Navigation", feature: "inbox",
    links: [{ label: "Inbox", to: "/mail" }],
    en: article("Connect Gmail and use Inbox", "Members with a Gmail account can read and send email in Helix.", [
      "Open Inbox at the top of the sidebar and select Connect Gmail account. Choose the intended Google account and review the permissions.",
      "Choose a folder such as Starred, Drafts, Sent or Archive. Search for a sender or filter for unread messages.",
      "Open a message to Reply or Forward. For a separate email, choose New message, check the recipients, add a subject and message, then send.",
    ], "Look in Sent for the outgoing email.", "If mail stops loading, check the Gmail connection in Settings and use Open Inbox. Check Sent before retrying a send."),
    nb: article("Koble til Gmail og bruk innboksen", "Medlemmer med Gmail kan lese og sende e-post i Helix.", [
      "Åpne Innboks øverst i sidepanelet og velg Connect Gmail account. Velg riktig Google-konto og se gjennom tillatelsene.",
      "Velg en mappe som Starred, Drafts, Sent eller Archive. Søk etter avsenderen eller vis bare uleste meldinger.",
      "Åpne en melding for å svare med Reply eller videresende med Forward. Velg New message for en ny e-post, sjekk mottakerne, skriv emne og melding og send.",
    ], "Du finner den sendte meldingen under Sent.", "Hvis e-posten ikke lastes inn, sjekk Gmail-tilkoblingen i Innstillinger og velg Åpne Innboks. Sjekk Sent før du sender på nytt."),
  },
  {
    id: "sidebar", group: "Navigation",
    links: [{ label: "My tasks", to: "/tasks" }, { label: "Projects", to: "/projects" }],
    en: article("Find your way around the sidebar", "Workspace, Modules and Organization group the links you have access to.", [
      "Select Search at the top, or press ⌘K on a Mac or Ctrl K on Windows, to find a page, project, task or person. Use the arrow keys and Enter to open a result.",
      "Open My tasks near the top for your assignments. Under Workspace, choose Projects for the full project directory.",
      "If you see Modules, select a module name to show its tools. The available links depend on your access and the work in this season.",
      "Find Members and Departments under Organization. To see people you have starred, open Members and select Favorites.",
    ], "Opening a module closes the one that was open. Helix remembers your choice for this account on this device.", "Following a link can open a collapsed module. If a tool is missing, check your access with the department lead."),
    nb: article("Finn frem i sidepanelet", "Du finner lenkene du har tilgang til under Arbeidsområde, Moduler og Organisasjon.", [
      "Velg Søk øverst, eller trykk ⌘K på Mac eller Ctrl K på Windows, for å finne en side, et prosjekt, en oppgave eller en person. Bruk piltastene og Enter for å åpne et treff.",
      "Åpne Mine oppgaver øverst for å se det du har fått tildelt. Velg Prosjekter under Arbeidsområde for å se hele prosjektlisten.",
      "Hvis du ser Moduler, velger du modulnavnet for å vise verktøyene. Hvilke lenker du ser, avhenger av tilgangen din og arbeidet i denne sesongen.",
      "Du finner Medlemmer og Avdelinger under Organisasjon. Velg Favoritter i medlemslisten for å se dem du har merket med stjerne.",
    ], "Når du åpner en modul, lukkes den som var åpen. Helix husker valget ditt for denne kontoen på denne enheten.", "En lenke kan åpne en lukket modul. Hvis du savner et verktøy, kan du be avdelingslederen sjekke tilgangen din."),
  },
  {
    id: "tasks", group: "Work", feature: "projects",
    links: [{ label: "My tasks", to: "/tasks" }],
    en: article("Find tasks and update status", "Check your assignments or open a department’s shared work.", [
      "Choose My tasks near the top of the sidebar. For department work, open Departments under Organization, choose a department and select Tasks.",
      "Choose New task to add work. Tasks you add from My tasks are assigned to you. Project and department leads can assign tasks to others from the project. Choose From email to paste an excerpt you can share with the project.",
      "Open a task from the list or board to check the project, assignees and deadline. Use Back to return to your filtered view.",
      "If you can edit the task, change its status to In progress or Done. For Blocked, explain what you need to continue. Select the title to edit the description of a task assigned to you.",
      "Use Comments on the task to ask a question or share an update with the project.",
      "Under Files, open the project’s Drive folder and save your file there. Then choose Attach file, paste the link from Google Drive and enter a name.",
    ], "A status change is visible wherever the task appears.", "Clear filters if a task disappears. Viewers can read tasks and update Files, but not change anything else. Ask your department lead to check your assignment and access."),
    nb: article("Finn oppgaver og oppdater status", "Se egne oppgaver eller arbeidet dere deler i avdelingen.", [
      "Velg Mine oppgaver øverst i sidepanelet. For å se avdelingens arbeid åpner du Avdelinger under Organisasjon, velger avdelingen og deretter Oppgaver.",
      "Velg New task for å legge til arbeid. Oppgaver du legger til fra Mine oppgaver, tildeles deg. Prosjekt- og avdelingsledere kan tildele oppgaver til andre fra prosjektet. Velg From email for å lime inn et utdrag du kan dele med prosjektet.",
      "Åpne en oppgave fra listen eller tavlen for å se prosjektet, hvem som er ansvarlig og fristen. Gå tilbake for å se samme utvalg.",
      "Har du redigeringstilgang, kan du endre status når du starter eller blir ferdig. Hvis du er blokkert, forklar hva du trenger for å komme videre. Velg tittelen for å endre beskrivelsen av en oppgave du har fått.",
      "Bruk Kommentarer på oppgaven for å stille et spørsmål eller dele en oppdatering med prosjektet.",
      "Åpne prosjektets mappe i Google Disk under Filer, og lagre filen der. Velg deretter Legg ved fil, lim inn lenken fra Google Disk og skriv inn et navn.",
    ], "Den nye statusen vises alle steder der oppgaven inngår.", "Fjern filtrene hvis en oppgave forsvinner. Med lesetilgang kan du se oppgavene og oppdatere Filer, men ikke endre noe annet. Be avdelingslederen sjekke tildelingen og tilgangen din."),
  },
  {
    id: "projects", group: "Work", feature: "projects",
    links: [{ label: "Projects", to: "/projects" }],
    en: article("Explore projects and milestones", "Compare projects across departments or focus on one department.", [
      "Choose Projects under Workspace. For one department, open Organization, select Departments and choose Projects on the department page.",
      "Use the layout buttons above the projects to switch between List, Board and Timeline. If you can edit a project, drag its card or press Space, use the left or right arrow and press Space to drop it.",
      "Open a project and select Tasks. List and Board show the same tasks. Select a milestone to filter both layouts.",
      "Use Overview for the brief, Activity for status changes and Budget for costs you can view.",
      "In an engineering project, use Design to add the subsystems you are responsible for in Edit systems. Each subsystem has one page with its concepts, design, production, files and feedback, and Home shows what to do next and leads you there. Under Design, turn on Compare with last year to see the last season Helix has beside your own design, with what changed, and write down what worked and what should change. If there are several ways to solve one, choose Add concept under Concepts and compare the cards. Then select Choose concept, pick one and write why. It gets a check mark and becomes the design. On each concept and on the design, link to its CAD, drawings, production files and design report in Google Drive, or mark what is not needed. Files shows all of them together. Under Design, choose Lock design when it is done, so the project lead can add it to the budget. Its parts then join the car under Systems in Engineering. Update their status until they are done.",
      "Use Files to choose the project’s folder in Google Drive and attach the files people need. Anyone who can open the project can update them. Drive still controls who can open each file.",
    ], "The same project can appear in several department groups and still count once in the total.", "Clear the search and filters, then check the season if a project is missing."),
    nb: article("Finn prosjekter og milepæler", "Sammenlign prosjekter på tvers av avdelinger eller se én avdeling om gangen.", [
      "Velg Prosjekter under Arbeidsområde. For én avdeling åpner du Avdelinger under Organisasjon og velger Prosjekter på avdelingssiden.",
      "Bytt mellom liste, tavle og tidslinje med visningsknappene over prosjektene. Har du redigeringstilgang, kan du dra et kort eller trykke mellomrom, flytte det med piltastene og trykke mellomrom igjen.",
      "Åpne et prosjekt og velg Tasks. Listen og tavlen viser de samme oppgavene. Velg en milepæl for å filtrere begge visningene.",
      "Du finner prosjektbeskrivelsen under Overview, statusendringer under Activity og kostnader du har tilgang til under Budget.",
      "I et teknisk prosjekt bruker du Design til å legge til delsystemene du har ansvar for i Rediger systemer. Hvert delsystem har én side med konsepter, design, produksjon, filer og tilbakemeldinger, og Hjem viser hva du skal gjøre nå, og tar deg dit. Under Design slår du på Sammenlign med i fjor for å se forrige sesong i Helix ved siden av ditt eget design, med det som er endret, og skriver ned hva som fungerte, og hva som bør endres. Finnes det flere måter å løse det på, velger du Legg til konsept under Konsepter og sammenligner kortene. Trykk så på Velg konsept, velg ett og skriv hvorfor. Det får et hakemerke og blir designet. På hvert konsept og på designet lenker du til CAD, tegninger, produksjonsfiler og designrapport i Google Drive, eller markerer det som ikke er nødvendig. Filer viser alle samlet. Under Design velger du Lås designet når det er ferdig, så kan prosjektlederen legge det inn i budsjettet. Delene legges da inn i bilen under Systemer i Teknisk. Oppdater statusen til de er ferdige.",
      "Under Filer velger du prosjektets mappe i Google Disk og legger ved filene folk trenger. Alle som kan åpne prosjektet, kan oppdatere dem. Google Disk styrer fortsatt hvem som kan åpne hver fil.",
    ], "Et prosjekt kan vises under flere avdelinger og likevel bare telle én gang i totalen.", "Tøm søket, fjern filtrene og sjekk sesongen hvis du savner et prosjekt."),
  },
  {
    id: "production-work", group: "Work", feature: "productionWork",
    links: [{ label: "Engineering projects", to: "/projects?area=production" }, { label: "Engineering tasks", to: "/production/tasks" }],
    en: article("Find Engineering projects and tasks", "Follow design and production work across departments in the current season.", [
      "In Workspace, open Projects and filter by Area: Engineering. Switch to Timeline to compare dates or Board to group projects by status.",
      "Choose Tasks under Engineering. Filter by project, department or assignee. For deadlines, choose Overdue, Next 7 days or No deadline.",
      "Open a task to see its project and milestone. Use Back to return to the same filters and layout.",
    ], "When a department updates a project, you see the change here and in Workspace.", "Clear filters to see all available engineering work. A project without tasks can still appear in Projects."),
    nb: article("Finn prosjekter og oppgaver i Teknisk", "Følg arbeidet med design og produksjon på tvers av avdelinger i inneværende sesong.", [
      "Åpne Prosjekter under Arbeidsområde og filtrer på Område: Teknisk. Velg Tidslinje for å sammenligne datoer eller Tavle for å gruppere prosjektene etter status.",
      "Velg Oppgaver under Teknisk. Filtrer etter prosjekt, avdeling eller ansvarlig. For frister kan du velge Forfalt, Neste 7 dager eller Ingen frist.",
      "Åpne en oppgave for å se prosjekt og milepæl. Gå tilbake for å se samme utvalg og visning.",
    ], "Når en avdeling oppdaterer et prosjekt, ser du endringen her og i Arbeidsområde.", "Fjern filtrene for å se alt tilgjengelig teknisk arbeid. Prosjekter kan vises selv om de ennå ikke har oppgaver."),
  },
  {
    id: "systems", group: "Work", feature: "componentSchedule",
    links: [{ label: "Systems", to: "/production/systems" }],
    en: article("Follow every subsystem of the car", "Systems shows the whole car: its systems, their subsystems and the parts in them.", [
      "Under Modules, expand Engineering and choose Systems. The list shows every subsystem, also those nobody has started on. Use the arrow beside a name to see its parts. In View settings you can show all parts, group by part and show weights.",
      "Select a subsystem to open its page. Under Feedback you can comment on any subsystem, and under Production on how it is made. If you are responsible for it, check a comment off when it is handled and write what you changed.",
      "When its design is locked, the parts get part numbers and join the car by themselves. Unlock the design if something has to change.",
      "Open the … menu for part versions and the bill of materials as a file.",
    ], "A subsystem has the same stage in Systems, in its project and on its own page.", "If a subsystem shows Not started, add it under Design in a project."),
    nb: article("Følg alle delsystemene i bilen", "Systemer viser hele bilen: systemene, delsystemene og delene i dem.", [
      "Åpne Teknisk under Moduler og velg Systemer. Listen viser alle delsystemene, også dem ingen har begynt på. Bruk pilen ved siden av navnet for å se delene. I Visningsinnstillinger kan du vise alle deler, gruppere etter del og vise vekt.",
      "Velg et delsystem for å åpne siden. Under Tilbakemeldinger kan du kommentere alle delsystemer, og under Produksjon hvordan de lages. Har du ansvar for det, krysser du av en kommentar når den er fulgt opp, og skriver hva du endret.",
      "Når designet er låst, får delene delenumre og legges inn i bilen av seg selv. Lås opp designet hvis noe må endres.",
      "Åpne …-menyen for delversjoner og stykklisten som fil.",
    ], "Et delsystem har samme fase i Systemer, i prosjektet og på sin egen side.", "Står det Ikke startet, legger du til delsystemet under Design i et prosjekt."),
  },
  {
    id: "component-schedule", group: "Work", feature: "componentSchedule",
    links: [{ label: "Schedule", to: "/production/schedule" }],
    en: article("Order parts and plan production", "Schedule shows what to order and make once a design is locked, and when.", [
      "Under Modules, expand Engineering and choose Schedule. The canvas takes each subsystem through Design, Prepare, Production and Assembly to the finished car. A subsystem with several concepts starts with Concept. Select a stage to open its steps in the card, and select it again to close it. Drag to move, and scroll with Ctrl or ⌘ to zoom.",
      "A new subsystem gets a suggested plan with the usual steps. Change the names, days and people under Production on its page or in the canvas, and choose Confirm plan when a stage is right. Its steps then appear in My tasks.",
      "When the design is locked, the subsystem appears in Plan. Slack is the number of working days it can slip before it misses its finish date, and the least slack comes first.",
      "Switch to Orders for the parts of the whole car. Set each one to To order, Ordered or In stock, and add the delivery date when the supplier has confirmed it. A registered purchase or delivery updates the status for you.",
      "When every part is in stock or has a date, open the subsystem and confirm Production and Assembly, which start after the last delivery.",
      "Switch to Machines to see what waits for each shared machine and which steps the queue delays.",
    ], "Confirmed steps are ordinary tasks in the project, and the schedule sets their deadlines.", "If a subsystem has no steps, choose Suggest plan. Its project needs a target date first."),
    nb: article("Bestill deler og planlegg produksjonen", "Plan viser hva som skal bestilles og lages når et design er låst, og når.", [
      "Åpne Teknisk under Moduler og velg Plan. Lerretet tar hvert delsystem gjennom Design, Klargjøring, Produksjon og Montering til ferdig bil. Et delsystem med flere konsepter starter med Konsept. Velg en fase for å åpne stegene i kortet, og velg den igjen for å lukke det. Dra for å flytte, og rull med Ctrl eller ⌘ for å zoome.",
      "Et nytt delsystem får en foreslått plan med de vanlige stegene. Endre navn, dager og personer under Produksjon på siden eller i lerretet, og velg Bekreft planen når fasen stemmer. Da kommer stegene i Mine oppgaver.",
      "Når designet er låst, vises delsystemet i Plan. Slakk er antall arbeidsdager det kan forsinkes før det ikke lenger rekker sluttdatoen, og minst slakk står øverst.",
      "Bytt til Bestillinger for delene til hele bilen. Sett hver del til Må bestilles, Bestilt eller På lager, og legg inn leveringsdatoen når leverandøren har bekreftet den. Et registrert kjøp eller en levering oppdaterer statusen for deg.",
      "Når alle deler er på lager eller har en dato, åpner du delsystemet og bekrefter Produksjon og Montering, som starter etter siste levering.",
      "Bytt til Maskiner for å se hva som venter på hver felles maskin, og hvilke steg køen forsinker.",
    ], "Bekreftede steg er vanlige oppgaver i prosjektet, og planen setter fristene.", "Har et delsystem ingen steg, velger du Foreslå plan. Prosjektet må ha en måldato først."),
  },
  {
    id: "inventory", group: "Work", feature: "componentSchedule",
    links: [{ label: "Inventory", to: "/production/inventory" }],
    en: article("Find what Helix already has", "Inventory lists car parts, materials, bolts and tools from every season, and where they are.", [
      "Under Modules, expand Engineering and choose Inventory. Search by name, details, location or season. In View settings you can group by type, location or season.",
      "Choose Add to inventory for one item, or Paste from a sheet in the … menu for many. Select a location or quantity in the list to change it.",
      "Set the quantity to 0 when something is used up. Use Edit or Remove in the … menu of an item for the rest.",
      "Open Deliveries and serial numbers in the … menu to register, install and move parts for this season's car. Test history is there too.",
    ], "Parts received for this season's car appear in Inventory by themselves. What is left over stays there next season.", "If a part has no quantity you can change, open Deliveries and serial numbers from its … menu."),
    nb: article("Finn det Helix allerede har", "Lager viser bildeler, materialer, bolter og verktøy fra alle sesonger, og hvor de ligger.", [
      "Åpne Teknisk under Moduler og velg Lager. Søk etter navn, detaljer, sted eller sesong. I Visningsinnstillinger kan du gruppere etter type, sted eller sesong.",
      "Velg Legg til på lager for én post, eller Lim inn fra et regneark i …-menyen for mange. Velg et sted eller antall i listen for å endre det.",
      "Sett antallet til 0 når noe er brukt opp. Bruk Rediger eller Fjern i …-menyen til posten for resten.",
      "Åpne Leveringer og serienumre i …-menyen for å registrere, montere og flytte deler til årets bil. Testhistorikk ligger også der.",
    ], "Deler som er mottatt til årets bil, vises i Lager av seg selv. Det som blir til overs, ligger der også neste sesong.", "Kan du ikke endre antallet for en del, åpner du Leveringer og serienumre fra …-menyen til delen."),
  },
  {
    id: "business-work", group: "Work", feature: "businessWork",
    links: [{ label: "Business & Marketing projects", to: "/business/projects" }, { label: "Business & Marketing tasks", to: "/business/tasks" }],
    en: article("Find Business & Marketing projects and tasks", "Follow marketing work and partnership deliverables across departments.", [
      "Under Modules, expand Business & Marketing, then open Marketing and choose Projects. Search for a name or filter by department to narrow the list.",
      "Open Deliverables under Partnerships to see partner commitments. Choose Tasks under Marketing for all module tasks. Filter by deadline or switch to Board.",
      "Open a task to check the assignees. A task shared by several people appears once in the list.",
    ], "Projects and Tasks remember their own settings. All participating departments see the same changes.", "Clear the search and filters. If a project has no tasks yet, look for it in Projects."),
    nb: article("Finn prosjekter og oppgaver i Forretning og markedsføring", "Følg markedsføring og partnerleveranser på tvers av avdelinger.", [
      "Åpne Forretning og markedsføring under Moduler, deretter Markedsføring og Prosjekter. Søk etter navn eller filtrer på avdeling for å avgrense listen.",
      "Velg Leveranser under Partnerskap for å se avtalte leveranser. Velg Oppgaver under Markedsføring for alle oppgavene i modulen. Filtrer etter frist eller velg Tavle.",
      "Åpne en oppgave for å se hvem som er ansvarlig. En oppgave med flere ansvarlige vises én gang i listen.",
    ], "Prosjektvisningen og oppgavevisningen husker hver sine innstillinger. Endringer vises hos alle avdelingene som deler arbeidet.", "Tøm søket og fjern filtrene. Hvis prosjektet ennå ikke har oppgaver, finner du det under Prosjekter."),
  },
  {
    id: "planning", group: "Work", feature: "planning",
    en: article("Plan a project and assign tasks", "Department leads and project managers can plan work within their scope.", [
      "In Projects, select New project. Enter a name, assign a lead and check the area, department and dates. Choose Create project.",
      "Open the project. Select the plus (+) beside Milestones, enter a title and due date and choose Create milestone.",
      "Open Tasks, select List above the tasks and select New task.",
      "Enter a title, select the milestone, assignee and due date and choose Backlog for future work or Todo for work ready to start. Select Create task.",
    ], "The task appears in the project’s task list. You can also find it on the department’s Tasks board.", "If you cannot select a milestone, create one in the same project before adding the task."),
    nb: article("Planlegg et prosjekt og fordel oppgaver", "Avdelingsledere og prosjektansvarlige kan planlegge arbeid på sine områder.", [
      "Velg Nytt prosjekt i Prosjekter. Skriv navn, velg prosjektleder og sjekk område, avdeling og datoer. Velg Create project.",
      "Åpne prosjektet og velg plusstegnet (+) ved Milestones. Skriv inn tittel og frist og velg Create milestone.",
      "Åpne Tasks, velg Liste over oppgavene og deretter New task.",
      "Skriv tittel og velg milepæl, ansvarlig og frist. Bruk Backlog for senere arbeid eller Todo for oppgaver som kan startes nå. Velg Create task.",
    ], "Du finner oppgaven i oppgavelisten for prosjektet og på tavlen under Oppgaver i avdelingen.", "Hvis du ikke kan velge en milepæl, opprett en i samme prosjekt før du legger til oppgaven."),
  },
  {
    id: "season", group: "Work", feature: "projects",
    links: [{ label: "Season Overview", to: "/season-overview" }],
    en: article("Read the season overview", "Follow progress across projects in the current season.", [
      "Open Season Overview under Workspace and locate the current phase on the schedule.",
      "Compare project progress with the phase dates. Check the remaining tasks, including work in Backlog.",
    ], "You can see which work is still open before the next phase.", "If progress looks low, check for work that has not started and confirm the selected project scope."),
    nb: article("Les sesongoversikten", "Følg fremdriften i prosjektene denne sesongen.", [
      "Velg Sesongoversikt under Arbeidsområde og finn gjeldende fase i tidsplanen.",
      "Sammenlign fremdriften med datoene for fasen. Se hvilke oppgaver som gjenstår, også i Backlog.",
    ], "Du ser hvilket arbeid som gjenstår før neste fase.", "Hvis fremdriften virker lav, se etter arbeid som ikke har startet og sjekk hvilke prosjekter som er med."),
  },
  {
    id: "schedule", group: "Work", feature: "schedule",
    en: article("Edit the season schedule", "Members with schedule permissions can update the shared phases.", [
      "In Workspace, open Season Overview, then Schedule actions and Edit schedule.",
      "Select a phase, update its dates and status and choose Save schedule.",
    ], "The overview displays the revised schedule for the season.", "To change the start of Test, adjust Car Unveiling in the Construction phase."),
    nb: article("Rediger sesongplanen", "Medlemmer med redigeringstilgang kan endre fasene i sesongplanen.", [
      "Velg Sesongoversikt under Arbeidsområde og velg Schedule actions og deretter Edit schedule.",
      "Velg en fase, oppdater datoer og status og velg Save schedule.",
    ], "Sesongoversikten viser den oppdaterte planen.", "For å endre starten på Test må du justere Car Unveiling i fasen Construction."),
  },
  {
    id: "vehicles", group: "Work", feature: "vehicles",
    links: [{ label: "Edit systems", to: "/departments/management/vehicle-systems" }],
    en: article("Maintain vehicle systems", "Catalog managers can organize systems and assign responsibility.", [
      "Under Modules, expand Engineering and choose Systems. Open its … menu and choose Edit systems. Select a system to inspect its subsystems and linked projects.",
      "Edit a subsystem. If Responsible people is available, select the responsible members and save the change.",
    ], "The catalog shows who is responsible for the selected subsystem.", "Before creating a system, check whether it already exists under another name or parent."),
    nb: article("Vedlikehold kjøretøysystemer", "Medlemmer med katalogtilgang kan organisere systemer og fordele ansvar.", [
      "Åpne Teknisk under Moduler og velg Systemer. Åpne …-menyen og velg Rediger systemer. Velg et system for å se delsystemer og tilknyttede prosjekter.",
      "Rediger et delsystem. Hvis du ser Responsible people, velg ansvarlige medlemmer og lagre endringen.",
    ], "Katalogen viser hvem som har ansvar for det valgte delsystemet.", "Før du oppretter et system, sjekk om det allerede ligger under et annet navn eller system."),
  },
  {
    id: "members", group: "People",
    links: [{ label: "Members", to: "/members" }, { label: "Favorites", to: "/members?favorites=1" }],
    en: article("Find members and filter favorites", "Search for a teammate or show only the people you have starred.", [
      "Under Organization, open Members. Search by name or Helix position. Use Add filter to narrow the list by access role (Admin or Member).",
      "Open a profile to see the member’s work. Select the star to add them to Favorites or select it again to remove them.",
      "In Members, select Favorites to show starred people. Select Favorites again to clear that filter. Use Display options to change grouping, order or columns.",
    ], "Clearing the filter keeps your stars.", "If the list is empty, clear the search and role filters. Open a profile and check the star."),
    nb: article("Finn medlemmer og vis favoritter", "Søk etter et teammedlem eller vis bare dem du har merket med stjerne.", [
      "Velg Medlemmer under Organisasjon. Søk etter navn eller verv i Helix. Bruk Legg til filter for å avgrense listen etter tilgangsrolle (Admin eller Member).",
      "Åpne en profil for å se hva personen jobber med. Velg stjernen for å legge personen til i Favoritter. Velg den igjen for å fjerne personen.",
      "Velg Favoritter i Medlemmer for å vise dem du har merket med stjerne. Velg Favoritter igjen for å fjerne filteret. Bruk Visningsvalg for å endre gruppering, rekkefølge eller kolonner.",
    ], "Stjernene beholdes når du fjerner filteret.", "Hvis listen er tom, tøm søket og fjern rollefiltrene. Åpne en profil og sjekk stjernen."),
  },
  {
    id: "position", group: "People", feature: "position",
    en: article("Edit an assigned Helix position", "Member administrators can update the position shown in the sidebar.", [
      "In Members, locate the correct person and use the pencil to open Edit member.",
      "In Details, update Assigned Helix Position and select Save member.",
    ], "The person’s sidebar shows the saved position. Changing it does not grant permissions.", "If someone else updated the record, reopen it and check the latest details before saving."),
    nb: article("Endre et medlems verv i Helix", "Medlemsadministratorer kan oppdatere vervet som vises i sidepanelet.", [
      "Finn riktig person i Medlemmer og velg blyanten for å åpne Rediger medlem.",
      "Oppdater Tildelt stilling i Helix under Detaljer og velg Lagre medlem.",
    ], "Medlemmet ser det lagrede vervet i sidepanelet. Endringen gir ingen nye tilganger.", "Hvis noen andre har gjort endringer, åpne medlemmet på nytt og sjekk opplysningene før du lagrer."),
  },
  {
    id: "departments", group: "People",
    links: [{ label: "Departments", to: "/departments" }],
    en: article("Find a department and open its work", "Departments you have joined appear first in the directory.", [
      "Under Organization, choose Departments. Check the department lead, your membership and the number of active projects.",
      "Open a department you can access. Choose Projects or Tasks in its header to see shared work.",
      "Use Home for an overview and Members to see who is in the department. Check Documents and Budget where available.",
    ], "The department page shows the controls available to you. Viewers can read without editing.", "If a row is restricted, ask the department lead to check your membership and access."),
    nb: article("Finn en avdeling og se arbeidet deres", "Avdelingene du er med i, vises først i listen.", [
      "Velg Avdelinger under Organisasjon. Se hvem som leder avdelingen, hvilken tilgang du har og hvor mange prosjekter som er aktive.",
      "Åpne en avdeling du har tilgang til. Velg Prosjekter eller Oppgaver øverst på avdelingssiden for å se arbeidet dere deler.",
      "Velg Hjem for oversikt og Medlemmer for å se hvem som er med. Se etter Dokumenter og Budsjett der du har tilgang.",
    ], "Avdelingssiden viser valgene du har tilgang til. Med lesetilgang kan du se innholdet uten å redigere det.", "Hvis en rad er låst, be avdelingslederen sjekke medlemskapet og tilgangen din."),
  },
  {
    id: "department-settings", group: "People", feature: "planning",
    en: article("Update a department’s home and documents", "Maintain the description and shared folder for a department you manage.", [
      "Under Organization, open Departments and select your department. On Home, select the description or Add a description, edit the text and choose Save.",
      "In Documents, choose Link shared folder if no folder is connected. In Department settings, paste the Google Drive folder link and choose Save settings.",
    ], "Members can open the shared folder from Documents.", "If a member cannot open the folder, check their access in Google Drive. Linking it does not grant access."),
    nb: article("Oppdater avdelingens forside og dokumenter", "Rediger beskrivelsen og den delte mappen for en avdeling du leder.", [
      "Velg Avdelinger under Organisasjon og åpne avdelingen din. Velg beskrivelsen eller Legg til en beskrivelse under Hjem, rediger teksten og velg Lagre.",
      "Velg Koble til delt mappe under Dokumenter hvis det ikke finnes en mappe der. Lim inn lenken til Google Disk-mappen under Avdelingsinnstillinger og velg Lagre innstillinger.",
    ], "Medlemmene kan åpne den delte mappen fra Dokumenter.", "Hvis noen ikke får åpnet mappen, sjekk tilgangen i Google Disk. Lenken gir ingen ny tilgang."),
  },
  {
    id: "membership", group: "People", feature: "membership",
    en: article("Change department and feature access", "Access administrators can manage a member’s permissions.", [
      "Under Organization, open Members and choose Edit member for the right person. Select Access.",
      "Under Department access, choose No access, Viewer, Member or Lead for each department.",
      "Review Feature access separately. Pipeline includes Agreements. Check the selections and choose Save access.",
    ], "The saved permissions determine which tools the member can use.", "If saving fails, reopen Access and check the current permissions before making another change."),
    nb: article("Endre avdelingstilgang og funksjonstilgang", "Tilgangsadministratorer kan styre hva et medlem har tilgang til.", [
      "Velg Medlemmer under Organisasjon og deretter Rediger medlem for riktig person. Åpne Tilgang.",
      "Velg Ingen tilgang, Lesetilgang, Medlem eller Leder for hver avdeling under Avdelingstilgang.",
      "Gå gjennom Funksjonstilgang separat. Tilgang til Pipeline inkluderer Avtaler. Kontroller valgene og velg Lagre tilgang.",
    ], "De lagrede valgene avgjør hvilke verktøy medlemmet kan bruke.", "Hvis lagringen mislykkes, åpne Tilgang på nytt og sjekk hva som er lagret før du gjør flere endringer."),
  },
  {
    id: "finance", group: "Finances", feature: "finance",
    links: [{ label: "Income & Spend", to: "/finance" }, { label: "Budgets", to: "/finance/budgets" }],
    en: article("Read income, spending and budgets", "Members with Finance access can compare spending with approved allocations.", [
      "Under Modules, expand Finance and open Income & Spend. Check the season, income and spending totals.",
      "Open Budgets, choose a department and inspect its projects. Compare approved amounts with purchases charged to each budget.",
      "If you have access to Finance projects, open Tasks to follow invoices. To track a grant report, choose New task in a project you manage and enter the deadline from the award letter.",
    ], "You can see how much of a published allocation remains.", "If figures are missing, check the season and whether the budget has been approved."),
    nb: article("Les inntekter, utgifter og budsjetter", "Medlemmer med tilgang til Økonomi kan sammenligne forbruk med godkjente beløp.", [
      "Åpne Økonomi under Moduler, velg Inntekter og utgifter og sjekk sesong, inntekter og utgifter.",
      "Åpne Budsjetter, velg en avdeling og se på prosjektene. Sammenlign godkjente beløp med innkjøpene som er ført på hvert budsjett.",
      "Har du tilgang til økonomiprosjekter, kan du følge opp fakturaer under Oppgaver. Velg Ny oppgave i et prosjekt du administrerer, og legg inn rapporteringsfristen fra tilskuddsbrevet.",
    ], "Du ser hvor mye som gjenstår av et publisert budsjett.", "Hvis tall mangler, sjekk sesongen og om budsjettet er godkjent."),
  },
  {
    id: "balance", group: "Finances", feature: "balance",
    en: article("Update the bank balance", "Finance editors can record a manual balance for a specific date.", [
      "Open Income & Spend under Finance. Find the bank balance and open the balance editor.",
      "Enter the combined account balance in NOK and set the As of date. Check the figures and select Save balance.",
    ], "The overview shows the recorded balance and its date.", "If it looks wrong, check whether the accounts were added together for the same date."),
    nb: article("Oppdater banksaldoen", "Økonomiansvarlige med skrivetilgang kan registrere saldoen på en bestemt dato.", [
      "Velg Inntekter og utgifter under Økonomi. Finn banksaldoen og åpne redigering.",
      "Skriv inn samlet saldo i NOK og angi dato under As of. Sjekk tallene og velg Save balance.",
    ], "Oversikten viser registrert saldo og dato.", "Hvis saldoen virker feil, sjekk at beløpene for alle kontoene gjelder samme dato."),
  },
  {
    id: "income", group: "Finances", feature: "income",
    en: article("Register income", "Finance members with registration access can record a payment received.", [
      "Open Finance, then Income & Spend. Check existing income for the same payment before selecting Register income.",
      "Enter the category, source, amount and date received. Check the payment method and reference before saving.",
    ], "The payment appears under Financing, in the group it belongs to.", "If the confirmation is missing, search by reference before submitting again."),
    nb: article("Registrer inntekt", "Økonomimedlemmer med registreringstilgang kan føre innbetalinger.", [
      "Åpne Økonomi og deretter Inntekter og utgifter. Sjekk om innbetalingen allerede er registrert før du velger Register income.",
      "Fyll inn kategori, kilde, beløp og mottaksdato. Sjekk betalingsmåte og referanse før du lagrer.",
    ], "Innbetalingen vises under Financing, i gruppen den hører til.", "Hvis bekreftelsen uteblir, søk på referansen før du prøver igjen."),
  },
  {
    id: "purchases", group: "Finances", feature: "purchases",
    links: [{ label: "Purchases", to: "/finance/purchases" }],
    en: article("Register a purchase or unpaid invoice", "Management members can submit a purchase with supporting documents.", [
      "Under Finance, open Purchases and choose Register a purchase. Enter what you bought, the total in NOK including VAT, supplier, purchase date and purpose.",
      "Select the payment method. For Unpaid invoice, enter the due date. If you choose I paid personally, enter your reimbursement details.",
      "Choose Attach receipt or invoice and wait for the upload to finish. The Project and budget section is optional. You can link the purchase later.",
      "Check the amount and choose Register purchase.",
      "Search or filter the list to find a purchase later. Select it to see its project, payment status and files.",
    ], "Keep the purchase reference from the confirmation.", "If the budget entry is missing, check the project and ask the lead whether the budget has been approved."),
    nb: article("Registrer et kjøp eller en ubetalt faktura", "Medlemmer av Management kan registrere innkjøp med bilag.", [
      "Åpne Innkjøp under Økonomi og velg Registrer et kjøp. Oppgi hva du kjøpte, totalbeløp i NOK inkludert merverdiavgift, leverandør, kjøpsdato og formål.",
      "Velg betalingsmåte. For Unpaid invoice oppgir du forfallsdato. Velger du I paid personally, fyller du inn opplysningene for refusjon.",
      "Velg Attach receipt or invoice og vent til bilaget er lastet opp. Det er valgfritt å fylle ut Project and budget. Du kan knytte kjøpet til et prosjekt og en budsjettpost senere.",
      "Sjekk beløpet og velg Register purchase.",
      "Søk eller filtrer i listen for å finne kjøpet igjen. Velg det for å se prosjekt, betalingsstatus og filer.",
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
      "Åpne prosjektet ditt i Prosjekter og velg Budget. Velg Create budget for et nytt utkast.",
      "Velg Add entry, beskriv kostnaden, skriv inn beløpet og velg Save entry. Gjenta for de andre kostnadene.",
      "Sjekk totalbeløpet og velg Send to department lead.",
    ], "Avdelingslederen får kostnadsforslaget til vurdering.", "Hvis utkastet kommer i retur, les kommentaren, rett opp utkastet og send det inn på nytt."),
  },
  {
    id: "department-budget", group: "Finances", feature: "budgetLead",
    en: article("Submit a department budget", "Department leads review project changes before sending a combined budget.", [
      "Open Departments under Organization, select your department and choose Budget. Check the changes proposed by each project.",
      "Return changes that need correction with a comment. Preview the included projects and total.",
      "When the package is complete, select Send department budget to Finance.",
    ], "Finance receives the department budget for a single decision.", "If the total looks wrong, compare the included proposals with the previously approved allocations."),
    nb: article("Send inn avdelingsbudsjettet", "Avdelingsledere vurderer prosjektendringer før de sender inn et samlet budsjett.", [
      "Velg Avdelinger under Organisasjon, åpne avdelingen din og velg Budsjett. Sjekk forslagene fra hvert prosjekt.",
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
      "Velg Budsjetter under Økonomi og åpne avdelingen som venter på vurdering.",
      "Sammenlign forslagene med sist godkjente beløp og sjekk totalsummen.",
      "Godkjenn budsjettet eller avslå med en kommentar om hva som må endres. Bekreft avgjørelsen.",
    ], "Godkjenning publiserer nye beløp. Avslag sender endringene tilbake som utkast og beholder tidligere godkjenninger.", "Hvis noen andre har behandlet saken, åpne avdelingsbudsjettet på nytt og sjekk status."),
  },
  {
    id: "funding", group: "Finances", feature: "head",
    links: [{ label: "Funding applications", to: "/finance/funding-applications" }],
    en: article("Track funding applications", "The Head of Finance can connect an application to planned spending.", [
      "Under Finance, select Income & Spend, then Funding applications. Choose Open on the application.",
      "Use Link budget entry to connect an existing cost or Propose purchase for a new need.",
      "When funding is confirmed, choose Record funding award and check the amount before saving.",
    ], "The application shows its linked costs and recorded funding.", "If a commitment is no longer needed, verify the obligation and use its release action."),
    nb: article("Følg opp søknader om støtte", "Økonomilederen kan koble en søknad til planlagte utgifter.", [
      "Velg Inntekter og utgifter under Økonomi og deretter Funding applications. Velg Open på søknaden.",
      "Bruk Link budget entry for en eksisterende kostnad eller Propose purchase for et nytt behov.",
      "Når støtten er bekreftet, velg Record funding award og sjekk beløpet før du lagrer.",
    ], "Søknaden viser tilknyttede kostnader og registrert støtte.", "Hvis en forpliktelse faller bort, sjekk at du har valgt riktig forpliktelse før du frigjør den."),
  },
  {
    id: "sponsor-reviews", group: "Finances", feature: "financeReviews",
    links: [{ label: "Sponsor funding reviews", to: "/finance/sponsor-reviews" }],
    en: article("Review sponsor funding", "Authorized reviewers can reconcile sponsor funding with Finance records.", [
      "Follow the review link to Sponsor funding reviews and open the relevant request.",
      "Compare the sponsor, season and amount with existing records. For a match, choose Link this record. Use this record also updates an unpaid record to the agreed amount.",
      "Check the details before choosing Confirm reviewed funding.",
    ], "The review connects the request to the correct funding record.", "If two records look similar, check the payment reference with Finance before confirming."),
    nb: article("Kontroller sponsormidler", "Godkjente saksbehandlere kan avstemme sponsormidler mot økonomiregistrene.", [
      "Følg lenken til Sponsor funding reviews og åpne riktig forespørsel.",
      "Sammenlign sponsor, sesong og beløp med eksisterende registreringer. Velg Link this record hvis du finner et treff. Use this record oppdaterer også en ubetalt registrering til avtalt beløp.",
      "Kontroller detaljene før du velger Confirm reviewed funding.",
    ], "Forespørselen knyttes til riktig finansiering.", "Hvis to registreringer ligner, avklar betalingsreferansen med økonomiansvarlig før du bekrefter."),
  },
  {
    id: "directory", group: "Partnerships and recruitment", feature: "directory",
    links: [{ label: "Companies", to: "/companies" }, { label: "Contacts", to: "/contacts" }],
    en: article("Add companies and contacts", "Members with directory access can link people to partner organizations.", [
      "Under Modules, expand Business & Marketing, then Partnerships. Open Companies and search for the organization before choosing New company.",
      "Edit a field in the table or use the pencil beside a link. Press Enter to save a single line or Escape to cancel. Open Contacts, search for the person and use New contact if needed.",
      "Choose the correct company, check the contact details and save.",
    ], "The contact is linked to the company in the directory.", "If the company is missing, check its spelling and confirm the company record was saved."),
    nb: article("Legg til bedrifter og kontaktpersoner", "Medlemmer med registertilgang kan knytte personer til samarbeidspartnere.", [
      "Åpne Forretning og markedsføring under Moduler, velg Partnerskap og deretter Bedrifter. Søk etter bedriften før du velger New company.",
      "Rediger et felt i tabellen eller bruk blyanten ved siden av en lenke. Trykk Enter for å lagre en linje eller Escape for å avbryte. Åpne Kontakter, søk etter personen og bruk New contact ved behov.",
      "Velg riktig bedrift, sjekk kontaktopplysningene og lagre.",
    ], "Kontaktpersonen knyttes til bedriften i registeret.", "Hvis du savner bedriften, sjekk skrivemåten og at bedriften er lagret."),
  },
  {
    id: "pipeline", group: "Partnerships and recruitment", feature: "pipeline",
    links: [{ label: "Pipeline", to: "/sponsor-pipeline" }],
    en: article("Move a deal or grant through Pipeline", "Pipeline members can follow sponsorship discussions and grant applications.", [
      "Under Modules, expand Business & Marketing, then Partnerships and choose Pipeline. For applications, select Grants in the Pipeline selector.",
      "Use the plus in a column to add an opportunity. Open its card to update the stage or drag it to another column.",
      "Assign the card to a Pipeline member and set a follow-up date. The owner sees the deadline in My tasks. Completing the follow-up clears the date on the card.",
      "For a signed sponsor agreement, confirm Won. For a successful grant, choose Approved. Finance checks any matching funding afterwards.",
    ], "Closing a deal removes its follow-up from My tasks. Invoice and payment dates are recorded separately.", "If a move is blocked, open the card to check required details before trying again."),
    nb: article("Følg opp avtaler og søknader i Pipeline", "Medlemmer med tilgang til Pipeline kan følge sponsordialog og tilskuddssøknader.", [
      "Åpne Forretning og markedsføring under Moduler og velg Partnerskap og deretter Pipeline. For søknader velger du Grants i menyen i Pipeline.",
      "Bruk plusstegnet i en kolonne for å legge til en mulighet. Endre fase i kortet eller dra det til riktig kolonne.",
      "Tildel kortet til et medlem med tilgang til Pipeline og sett en dato for oppfølging. Den ansvarlige ser fristen i Mine oppgaver. Når oppfølgingen er fullført, fjernes datoen fra kortet.",
      "For en signert sponsoravtale bekrefter du Won. For en innvilget søknad velger du Approved. Økonomi kontrollerer eventuell eksisterende finansiering etterpå.",
    ], "Når avtalen lukkes, fjernes oppfølgingen fra Mine oppgaver. Fakturadato og betalingsdato registreres separat.", "Hvis du ikke kan flytte kortet, åpne det og sjekk obligatoriske felt før du prøver igjen."),
  },
  {
    id: "agreements", group: "Partnerships and recruitment", feature: "agreements",
    links: [{ label: "Agreements", to: "/partner-deals" }],
    en: article("Follow partner agreements and deliverables", "Members with agreement access can check commitments after signing.", [
      "Under Business & Marketing, open Partnerships, then Agreements. Select the partner and season. Review the agreed contributions.",
      "Check Status to see when an agreement ends. Expiring soon means 90 days or less are left, so contact the partner about renewing. Use Filter agreements to see one status at a time.",
      "Open Deliverables and filter the tasks by status. If you can manage deliverables, update the responsible person and due date.",
      "Check the invoicing task for the dates the invoice was sent and paid.",
    ], "You can distinguish outstanding commitments from completed work.", "Check filters and the agreement season before creating another deliverable."),
    nb: article("Følg opp partneravtaler og leveranser", "Medlemmer med avtaletilgang kan sjekke forpliktelser etter signering.", [
      "Åpne Partnerskap under Forretning og markedsføring. Velg Avtaler og finn riktig partner og sesong. Se gjennom avtalte bidrag.",
      "Se under Status når en avtale går ut. Utløper snart betyr at det er 90 dager eller mindre igjen, så ta kontakt med partneren om fornyelse. Bruk Filtrer avtaler for å se én status om gangen.",
      "Åpne Deliverables og filtrer oppgavene etter status. Har du redigeringstilgang, kan du oppdatere ansvarlig og frist.",
      "Sjekk faktureringsoppgaven for å se når fakturaen ble sendt og betalt.",
    ], "Du ser hvilke forpliktelser som gjenstår og hvilke som er oppfylt.", "Sjekk filtre og sesong før du oppretter en ny leveranse."),
  },
  {
    id: "partner-requests", group: "Partnerships and recruitment", feature: "partnerRequests",
    links: [{ label: "Partner requests", to: "/partner-requests" }],
    en: article("Answer partner requests", "Request administrators can follow up enquiries sent from the partner portal.", [
      "Under Business & Marketing, open Partnerships, then Partner requests. Filter by status and select a request to read the conversation.",
      "Choose Assign to me, or assign another administrator. Only the assigned administrator can reply or change the status.",
      "Write a shared reply and send it. Change the status when you need more information or finish the follow-up.",
    ], "The partner sees the reply, status and history in the partner portal.", "If the request changed while you were writing, reload it before sending again. Completed and declined requests are read-only."),
    nb: article("Svar på partnerforespørsler", "Forespørselsansvarlige kan følge opp henvendelser fra partnerportalen.", [
      "Åpne Partnerskap under Forretning og markedsføring og velg Partnerforespørsler. Filtrer etter status og velg en forespørsel for å lese samtalen.",
      "Velg Tildel til meg, eller tildel en annen administrator. Bare den tildelte administratoren kan svare eller endre status.",
      "Skriv et delt svar og send det. Endre status når du trenger mer informasjon eller er ferdig med oppfølgingen.",
    ], "Partneren ser svaret, statusen og historikken i partnerportalen.", "Hvis forespørselen ble endret mens du skrev, last den inn på nytt før du sender igjen. Fullførte og avslåtte forespørsler kan bare leses."),
  },
  {
    id: "partner-access", group: "Partnerships and recruitment", feature: "partnerRequests",
    links: [{ label: "Partner access", to: "/partner-access" }],
    en: article("Manage partner access", "Request administrators can decide who may use the partner portal.", [
      "Under Business & Marketing, open Partnerships, then Partner access. Choose Add partner and enter the name, agreement tier, first day and last day.",
      "Select the partner and choose Add contact. Enter the email address the contact will use to sign in. Tell the contact yourself, because no invitation is sent.",
      "To change the agreement or remove access, select the pencil beside the partner or contact. Turn off Portal access to remove it.",
    ], "The change applies the next time the contact opens a page or downloads a file.", "The agreement dates apply to every contact. Access lasts through the last day. Bronze includes Engagement Requests. Silver and higher tiers also include Talent Directory."),
    nb: article("Administrer partnertilgang", "Forespørselsansvarlige kan bestemme hvem som kan bruke partnerportalen.", [
      "Åpne Partnerskap under Forretning og markedsføring og velg Partnertilgang. Velg Legg til partner, og fyll inn navn, avtalenivå, første dag og siste dag.",
      "Velg partneren og deretter Legg til kontakt. Skriv inn e-postadressen kontakten skal logge inn med. Gi beskjed til kontakten selv, for det sendes ingen invitasjon.",
      "Velg blyanten ved partneren eller kontakten for å endre avtalen eller fjerne tilgang. Slå av Portaltilgang for å fjerne den.",
    ], "Endringen gjelder neste gang kontakten åpner en side eller laster ned en fil.", "Avtaledatoene gjelder alle kontaktene. Tilgangen varer ut den siste dagen. Bronse gir tilgang til Engagement Requests. Sølv og høyere nivåer gir også tilgang til Talent Directory."),
  },
  {
    id: "recruiting", group: "Partnerships and recruitment", feature: "recruiting",
    links: [{ label: "Applications", to: "/recruiting/applications" }, { label: "Positions", to: "/recruiting/positions" }],
    en: article("Review applications and manage positions", "Recruiters with active access can review applicants and maintain openings.", [
      "Under Modules, open Recruiting and choose Applications. Filter by stage, season or position. Use the layout buttons to switch to the board, or display settings to group applications.",
      "Change the stage in the list, or move the card on the board. The stages are New, Reviewing, Interview, Offer, Accepted and Rejected.",
      "Open the application to review its details. Reject application moves it to Rejected after confirmation and can send an email. Rejected applications and files are deleted after 60 days. Delete application removes them permanently at once.",
      "Open Positions to filter by visibility or group by department. Check the description and visibility before saving.",
    ], "The season shows the updated applications and positions. Visible openings can appear on the public site.", "Clear the search and select All positions before recreating a missing position."),
    nb: article("Vurder søknader og administrer stillinger", "Medlemmer med aktiv rekrutteringstilgang kan vurdere søkere og vedlikeholde utlysninger.", [
      "Åpne Rekruttering under Moduler og velg Søknader. Filtrer etter steg, sesong eller stilling. Bruk visningsknappene for å bytte til tavle, eller visningsinnstillingene for å gruppere søknader.",
      "Endre steget i listen, eller flytt kortet på tavlen. Stegene er Ny, Vurderes, Intervju, Tilbud, Akseptert og Avslått.",
      "Åpne søknaden for å se opplysningene. Avslå søknad flytter den til Avslått når du bekrefter, og kan sende e-post. Avslåtte søknader og filer slettes etter 60 dager. Slett søknad sletter dem permanent med en gang.",
      "Åpne Stillinger for å filtrere etter synlighet eller gruppere etter avdeling. Sjekk beskrivelsen og synligheten før du lagrer.",
    ], "Søknader og stillinger oppdateres for sesongen. Synlige utlysninger kan vises på den offentlige nettsiden.", "Tøm søket og velg Alle stillinger før du oppretter en stilling på nytt."),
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
      "Open your profile menu at the bottom left and select Workspace settings. Find Feature toggles.",
      "Turn a switch on or off. Each change saves automatically.",
      "Turn off Report a bug to pause new bug reports and feature requests. Existing tasks stay unchanged.",
    ], "Disabled features disappear from navigation. Changes take effect for other members when they reload or return to the tab.", "If a change fails, reload to check the saved setting before trying again."),
    nb: article("Slå funksjoner av eller på", "Plattformadministratorer kan endre hvilke funksjoner som er tilgjengelige for alle, også administratorer.", [
      "Åpne profilmenyen nederst til venstre og velg Innstillinger for arbeidsområdet. Finn Funksjonsbrytere.",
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
