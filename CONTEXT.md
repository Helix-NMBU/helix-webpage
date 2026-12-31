# Helix member platform

This glossary distinguishes a member's organizational assignments from the permissions they receive in the internal platform.

## Identity and access

**Member**:
A person with an account in the Helix internal platform.

**Department**:
One of Helix's organizational groups. A member has a home department.

**Organizational position**:
A job or leadership position at Helix, such as Head of Finance or Deputy Project Manager. A member can hold multiple positions.

**Management**:
The group formed by all department leads, the Project Manager, and the Deputy Project Manager. It is derived from members' organizational positions.

**Platform role**:
One of the controlled access groups assigned to a member: Project Manager, Department Lead, Team Member, or Platform administrator. Members can hold multiple platform roles.

**Feature access**:
Authorization to use one named internal feature. The server checks feature access for requests; hiding a tab does not grant or revoke access by itself.

_Avoid_: using "role" without saying whether it means an organizational position or a platform role.

## Project finances

**Project lead**:
A member assigned to lead a particular project. This assignment is distinct from the platform-wide Project Manager role.

**Component**:
A subsystem from the vehicle catalog that a project designs and builds, such as uprights, with a list of the parts and materials it needs. Its name comes from the catalog, and its owners are the people responsible for the subsystem that season. A finished design is locked by its owners or a project lead, and the project lead can add its total to the project budget as one entry. When the design is finished, its parts join the car by themselves, and each one gets a part number that follows it from then on. They leave it while the design is open again. The interface says subsystem, because members see the two as the same thing.

**Concept**:
One way to solve a component, with its own description, files and list of parts. A component with several concepts has no chosen design until its owners or a project lead choose one and write why. The others are kept as they were. The chosen concept is the design of the component, and only that one reaches the budget and the bill of materials.

**Component files**:
The files a concept hands in: CAD, drawings, production files and a design report. Drawings and production files are left out when every part is bought. A row is complete when it links to at least one file in Google Drive or is marked as not needed. Files can still change after the design is finished.

**Next step**:
The one thing the owners of a component should do now, worked out from its design and plan: last year's approach, a description, cost estimates, open feedback, a choice, and after the design which parts to order, the plan, delivery dates, files and its steps. It is a guide and never stops anybody from doing something else first.

**Last year's approach**:
What the owners of a component should know before they design it again: the chosen design, parts, files and feedback from the latest earlier season Helix has, and notes the owners write themselves. It is shown beside the new design, with the parts that changed. The earlier design is read-only, and the notes belong to this season's component.

**Feedback**:
Comments on a component, from a presentation such as the Concept Event or from any member at any time. Each one is about a concept, the whole component or its production. The owners or a project lead check it off when it is handled, with an optional answer. A resolved comment is kept, so the reasons behind a design stay available.

**Stage**:
One of the four parts of a component schedule: Design, Prepare, Production and Assembly. The type of a step decides its stage, so nobody sets it. Each one opens in turn: Prepare when the design is finished, and Production and Assembly when every part is in stock or has a delivery date. A stage that is not open is not shown, unless it was confirmed earlier. A component is ready for production when its design is finished and every step in Prepare is done.

**Order status**:
Whether a part of a finished design is not checked, to order, ordered or in stock. An ordered part gets a delivery date when the supplier has confirmed it, and production cannot start until the last one has arrived. A bought part in the car has this as its status, wherever it is changed, and purchases and deliveries that cover the whole quantity prove it.

**Suggested plan**:
The usual steps of a stage before anybody has agreed to them. They count in the dates of the schedule, but they are not tasks: nobody sees them outside the schedule or can start them. An owner of the component or a project lead confirms each stage once it is open, and Prepare only after every part is checked. A confirmed stage stays confirmed and can still be edited.

**Component schedule**:
The steps that take a component from its design to the car, and the date it has to be finished. A planned component has a milestone in its project with the same name, whose target date is that finish date. A component gets a suggested plan with its usual steps when it is added to a project.

**Step**:
A task in the milestone of a planned component. It takes a number of working days and can wait for other steps, also in other components. Its deadline is calculated from the finish date and the steps that wait for it, so nobody sets it by hand. Finishing a step moves the component's parts on in the bill of materials.

**Slack**:
The working days a step or component can slip before a finish date is missed. A step is critical when nothing in its component has less slack.

**Machine**:
A shared machine or place that a step needs and that takes one job at a time. The queue for a machine can delay a step that has slack of its own.

**Possible extra**:
An item in a component that is only bought if there is money left. The possible extras of a component form one budget entry with its own priority.

**Project budget**:
A project's planned purchases and their budgeted amounts and priorities. Its project lead submits it for department review; Head of Finance approves its included changes as part of the department budget submission.

**Department budget**:
A department's allocated planned purchases, grouped by project with project subtotals and a combined department total.

**Department budget submission**:
The department budget sent by a department lead for one Head of Finance decision. It identifies the project changes included and the projects that are unfinished.

**Budget revision**:
A proposed change to a budget that has already been approved. The revised contents require department approval and Finance approval again.

**P0 purchase obligation**:
A mandatory budget entry tied to an awarded funding application's purchase conditions or another approved deal obligation. Project leads choose ordinary priorities P1 through P4 rather than assign P0 themselves.

**Purchase completion**:
An explicit confirmation that everything required by a budget entry has been purchased, possibly across several orders. It is separate from invoice payment and the amount spent.

## Vehicle engineering

**Car build**:
The car of a season. Helix builds one each season, so it exists from the start and nobody creates it. Older seasons can have more. Each build has one engineering bill of materials (BOM) shared across projects.

**Part revision**:
A specific design version of a numbered part. Existing uses keep their selected version until someone changes them.

**BOM placement**:
One use of an assembly or part revision in a build. Its quantity applies per parent assembly, regardless of how many projects reference it.

**Part status**:
How far a placed part has come: designed, ordered, in production or done. People set it, and purchases and deliveries that cover the whole quantity move it on. It changes without a new version of the bill of materials.

**Receipt**:
A quantity of physical goods delivered against a supply commitment. Sponsored goods can arrive without a purchase or payment.

**Competition cost**:
The value calculated for an event under a particular rule version. A sponsored part can have a competition cost even when the team paid nothing.

**Inventory item**:
Something Helix owns, in any season: a car part, material, fastener or tool, with a quantity and a location. Stock received for this season's car is listed too, but changes only through its deliveries, installations and moves. What is left when the season ends becomes an ordinary item the first time somebody edits it. An item that is used up has quantity zero; one that was a mistake is removed.

**Physical component**:
An individual item made or acquired to a part revision. The item's installation history determines which test runs count toward its usage.
