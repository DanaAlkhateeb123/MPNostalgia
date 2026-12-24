// Run with: npm install --no-save docx, then node docs/generate-documentation.cjs
const fs = require('fs');
const path = require('path');
const {Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
  WidthType, ShadingType, HeadingLevel, PageBreak, Header, Footer, PageNumber,
  AlignmentType, BorderStyle, LevelFormat, ImageRun} = require('docx');

const ink='142B4A', gold='13A6A0', muted='667085', pale='EEF4F8', white='FFFFFF';
const pages = [
  {title:'Project overview', sections:[
    ['1.1 Project summary', 'Nostalgia is a marketplace for buying and selling pre-owned items, including everyday products, antiques and collectibles. Sellers publish listings for review, buyers discover items or bid in auctions, and couriers coordinate collection and delivery within the platform. Administrators supervise the marketplace.'],
    ['1.2 Problem statement', 'Independent resale can spread item descriptions, offers, payment expectations and delivery arrangements across separate conversations. Buyers and sellers need a shared record of the transaction and a clear view of what happens next.'],
    ['1.3 Proposed solution', 'The application connects listings, checkout, delivery assignments, tracking events and notifications. A dedicated assistant answers questions about Nostalgia using a help guide and bounded, authorized database context.'],
    ['1.4 Scope', 'The local application includes account management, listing moderation, fixed-price orders, auctions, courier workflows, reviews, contact messages and an admin workspace. Cash on delivery and a configurable local JoPACC demonstration are supported. Live bank settlement and continuous GPS tracking are outside the verified scope.'],
    ['1.5 Objectives', 'Make item discovery and order progress understandable; enforce ownership and workflow rules on the server; coordinate delivery within courier capacity; and keep operational records available to authorized roles.']]},
  {title:'Stakeholders and requirements', sections:[
    ['2.1 Roles', 'A member can act as buyer or seller. A courier handles assigned delivery tasks. An administrator reviews and manages marketplace records. Permissions are enforced by authenticated endpoints and role or ownership checks.']],
    table:[['Role','Primary responsibility'],['Buyer','Discover, save, order, bid, track and confirm receipt.'],['Seller','Create listings, manage auctions and prepare pickup.'],['Courier','Respond to offers, verify pickup and record delivery.'],['Administrator','Review listings, users, orders, auctions, couriers and feedback.']],
    after:[['2.2 Functional requirements', 'Accounts require unique email addresses. Listings include category, condition, material, location and images. Checkout calculates the payable amount on the server. Auction bids must exceed the current bid by the configured minimum increment. Delivery updates are reflected in tracking.'],
    ['2.3 Quality requirements', 'The interface supports English and Arabic with localization and right-to-left presentation. Protected actions require authentication and anti-forgery protection where applicable. Server-side validation and database constraints protect core records. Responsive layouts support smaller screens.']]},
  {title:'User stories and acceptance criteria', table:[
    ['ID','Story and observable acceptance criterion'],
    ['US-01','As a buyer, I can filter listings and open details to compare price, condition and seller.'],
    ['US-02','As a seller, I can submit a listing with photos. It enters review and becomes publicly visible only after approval.'],
    ['US-03','As a bidder, I can submit a valid higher bid on a live auction. My own listing cannot be purchased or bid on.'],
    ['US-04','As a buyer, I can see the item price, applicable discount and delivery fee before confirming.'],
    ['US-05','As a seller, I can provide pickup details and start preparation. The delivery becomes eligible for a courier offer.'],
    ['US-06','As a courier, I can accept an offer, verify the seller’s pickup code and record hand-off.'],
    ['US-07','As a buyer, I can confirm receipt after delivery and leave an order review.'],
    ['US-08','As an administrator, I can review records and manage courier accounts from the admin workspace.']],
    after:[['2.4 Acceptance boundary','These criteria describe intended observable behavior. The test matrix later distinguishes source inspection from executed checks.']]},
  {title:'System architecture', sections:[
    ['3.1 Application layers','The web application uses ASP.NET Core MVC on .NET 10. Razor views serve the page shells. Static CSS, JavaScript and assets under wwwroot/legacy provide the interactive interface. API controllers validate requests and call services or Entity Framework Core.'],
    ['3.2 Data access','ApplicationDbContext uses the SQL Server provider. Code First migrations define schema changes. Identity uses integer user keys and its own support tables. The application does not apply migrations automatically at startup.'],
    ['3.3 Background processing','Hosted workers close expired auctions, process email jobs and revisit expired delivery offers. The application must be running for these workers to make progress.'],
    ['3.4 External boundaries','The assistant calls an Ollama-compatible local chat endpoint. Email delivery requires configured mail credentials and connectivity. The JoPACC demonstration updates local records without contacting a bank.']],
    flow:['Browser / Razor + JavaScript','MVC API controllers','Domain services / EF Core','SQL Server']},
  {title:'Data model', sections:[
    ['3.5 Entity groups','NostalgiaUser extends ASP.NET Core Identity. User settings and pickup or delivery addresses are associated with users. Categories classify listings, which own image and view records. Favorites connect users to listings.']],
    table:[['Group','Entities and purpose'],['Marketplace','Category, Listing, ListingImage, ListingView, Favorite'],['Auctions','Auction, Bid, AuctionReminder'],['Commerce','Order, Payment, Review'],['Fulfillment','Delivery, PickupDetails, DeliveryAssignmentOffer, OrderTrackingEvent'],['Communication','Notification, EmailJob, Feedback'],['Administration','AdminSetting, CourierProfile, Identity roles and user tables']],
    after:[['3.6 Integrity','Order numbers and category keys are unique. A listing has at most one auction. Orders require different buyer and seller IDs. Monetary fields use JOD and database checks protect nonnegative prices and valid auction dates. Listing submission IDs help prevent duplicate submissions.']]},
  {title:'Relationships and lifecycle', sections:[
    ['3.7 Relationship map','A seller owns many listings. Each listing belongs to a category and may have images, views, favorites and one auction. An auction has many bids and may reference a winning user. An order links a buyer, seller and listing.'],
    ['3.8 Order records','An order has a payment, a delivery, tracking events and an optional review. A delivery can have pickup details and assignment offers. Notifications may link to orders, listings or auctions. Email jobs can reference notifications.']],
    flow:['Listing → Order (buyer + seller)','Order → Payment + Delivery','Delivery → Pickup details + courier offers','Order → Tracking events + review'],
    after:[['3.9 Time and money','Persisted timestamps generally use UTC. JordanTime handles local time presentation. JOD is the currency code stored with prices. Delivery fees and coupon percentages are read from configuration, with final calculations made by the server.']]},
  {title:'Accounts and security', sections:[
    ['4.1 Registration and authentication','ASP.NET Core Identity manages password hashing, sign-in and cookie authentication. The configured password policy requires at least 10 characters, a digit, uppercase and lowercase letters, and three distinct characters. Unique email is required. Five failed attempts can trigger a 15-minute lockout.'],
    ['4.2 Authorization','API controllers require authentication or role membership where appropriate. Resource queries scope private orders, notifications and profiles to the current user. Unauthorized API requests return 401 and forbidden requests return 403.'],
    ['4.3 Request protection','The application configures automatic anti-forgery validation for unsafe MVC requests and a RequestVerificationToken header. The auth cookie is HttpOnly and uses SameSite Lax. Secure policy follows the request scheme, so HTTPS is important for deployment.'],
    ['4.4 Verification and account controls','Email OTP and delivery services support verification workflows. Admin courier management includes a password reset endpoint. Passwords, OTP values, connection strings and mail credentials must never be included in shared documentation.']]},
  {title:'Listings and discovery', sections:[
    ['4.5 Listing creation','The seller supplies a title, category, condition, material, item location, description and photos, then chooses fixed price or auction. Submission IDs and a unique seller/submission index guard against duplicate creation.'],
    ['4.6 Moderation','New listings are reviewed by an administrator before public publication. Review decisions and reasons are stored with reviewer and time fields. Listing status controls availability in marketplace views.'],
    ['4.7 Discovery','The home page links to categories and featured items. Category results support filtering and sorting. Item details show images, seller information, condition and price. Favorites and recently viewed records help members return to items.'],
    ['4.8 Ownership and editing','The backend checks ownership for seller changes. An item with an active order cannot be freely edited or deleted. A seller cannot buy their own listing. Public availability is checked again at checkout.']]},
  {title:'Auction workflow', sections:[
    ['4.9 Auction creation','A seller selects auction mode and supplies a starting price and start/end times. An administrator reviews the listing and auction before it becomes available. Dates and prices are validated.'],
    ['4.10 Bidding','A live auction accepts eligible bids according to server rules. The minimum increment in AuctionLifecycleService is 10 JOD. The seller cannot bid on their own item. Bid records preserve bidder, amount and time. Reminders can be saved or removed.'],
    ['4.11 Closing','AuctionClosingWorker scans for expired active or live auctions every 10 seconds while the app runs. Closing selects the highest bid, with earlier bid time and ID used for ties, records the winner and creates notifications. Auctions without bids close without a winner.'],
    ['4.12 Winner checkout','The winner can continue to checkout after the auction ends, subject to the server’s eligibility checks. Coupons are not applied to auction bids. Pausing or administrative closing is handled separately from normal expiry.']],
    flow:['Approved auction → Live','Eligible bids → Current bid','Expiry → Winner or no bids','Winner → Checkout']},
  {title:'Checkout and payments', sections:[
    ['4.13 Quote and order','The buyer selects an item and supplies delivery contact and location details. The quote endpoint resolves the item or winning bid and calculates delivery from coordinates. The server rechecks the item and amount when creating the order.'],
    ['4.14 Price breakdown','For fixed-price items, a valid configured coupon can reduce the item amount. The total equals item amount minus discount plus delivery fee. The code stores item price, discount, fee, commission, seller amount and total separately. Delivery fee bounds are configurable.'],
    ['4.15 Payment methods','Cash on delivery records a pending payment until cash collection and receipt are confirmed in the delivery flow. JoPACC Demo is enabled by configuration and simulates a successful payment locally using a DEMO reference. It does not contact a bank or settle funds.'],
    ['4.16 Cancellation','A buyer may cancel before pickup arrangements are recorded while the order is in an eligible state. For a paid order, the code retains a 5% item commission and records the remaining amount as refund pending. Actual external refund settlement is not established by that record.']]},
  {title:'Delivery and tracking', sections:[
    ['4.17 Seller preparation','After order confirmation, the seller records pickup contact and location and starts preparation. A delivery offer is eligible when pickup details exist and the order is Preparing. Both prerequisites are checked by the assignment service.'],
    ['4.18 Assignment','The service considers active courier accounts with fewer than three open deliveries or pending offers. Availability is derived automatically. Offers expire after 10 minutes. A declined offer is excluded for that delivery, while expired offers may be retried after a cooldown. An unassigned delivery can be surfaced to administrators.'],
    ['4.19 Handover','The courier accepts the offer, records arrival and verifies the seller’s six-digit pickup code. The code service uses a random code, salted PBKDF2 verification and protected storage for reveal. Codes expire after two days; repeated failed verification can trigger a 15-minute lockout.'],
    ['4.20 Completion','The courier starts delivery after pickup and records hand-off. For cash orders the courier confirms collection. The buyer confirms receipt to complete the order. Tracking events and notifications communicate the changes to the relevant participants.']],
    flow:['Pickup scheduled → Preparing','Courier assigned → Pickup in progress','Picked up → Out for delivery','Delivered awaiting buyer → Completed']},
  {title:'Administration', sections:[
    ['4.21 Admin workspace','The admin area provides dashboard summaries and pages for users, listings, orders, deliveries, couriers, auctions, reports, feedback and settings. Admin endpoints are protected by the ADMIN role.'],
    ['4.22 Moderation and accounts','Administrators review submissions and manage account activation. Courier administration supports account creation, profile updates and password reset. Account status controls access, and courier availability is calculated from open workload.'],
    ['4.23 Operational visibility','Order and delivery views expose records needed to follow fulfillment. Auction management supports lifecycle actions. Feedback and contact submissions are available for review. Settings include marketplace information and notification preferences.'],
    ['4.24 Presentation','Admin lists use filtering or search where implemented. Check the specific page for available controls. Newest-first ordering should be verified when adding a new list endpoint.']]},
  {title:'AI assistant', sections:[
    ['4.25 Purpose','The Nostalgia assistant answers questions about marketplace features and the signed-in user’s authorized information. It can explain the buying, selling, auction and delivery processes and answer in the language of the question.'],
    ['4.26 Data flow','AssistantChatService combines a public help guide, bounded conversation history and context from AssistantSiteContext. The context can include matching public listings, categories, relevant auctions, and the current user’s own orders, listings, favorites and notification settings. Queries are read-only and limited in size.'],
    ['4.27 Model connection','The service sends a chat request to the configured Ollama base URL and model. Defaults are localhost:11434 and qwen3.5:9b. Requests have a 100-second timeout. The service limits users to 12 questions per minute and returns an availability error if the model cannot be reached.'],
    ['4.28 Guardrails','The assistant is instructed to avoid inventing missing facts, revealing other users’ private data or requesting credentials. It cannot place orders or change accounts. Model responses can still be imperfect and should be checked against authoritative pages.']],
    flow:['User question','Authorized context + help guide','Local model response','Read-only answer']},
  {title:'Notifications and communication', sections:[
    ['4.29 In-app notifications','Notifications store recipient, category, title, body, read state and optional links to a listing, order or auction. The navbar preview uses a bounded query and a separate unread count. The full notifications page exposes additional actions.'],
    ['4.30 Email queue','ApplicationDbContext queues email jobs when new notifications are saved. A hosted email worker processes queued work. Delivery depends on valid mail configuration and external connectivity. A queued job alone does not prove delivery to an inbox.'],
    ['4.31 Preferences','User settings store notification preferences. The profile and settings endpoints support authorized changes. Email verification and account messages are handled by the OTP and email services.'],
    ['4.32 Reviews and contact','A buyer can submit feedback for an eligible completed order. Reviews retain satisfaction and seller ratings with text. Contact messages are stored separately for administrative handling. Public review presentation avoids exposing private follow-up information.']]},
  {title:'Interface guide', sections:[
    ['4.33 Public pages','The home page introduces the marketplace, categories and featured items. Search and category navigation lead to listing details. Auction pages show live bids and time remaining. The contact and about pages explain support and the marketplace.'],
    ['4.34 Member workspace','The account drawer links to listings, profile, orders, favorites and settings. My Orders separates buying and selling. Tracking shows status progression and the next available action. Checkout displays the order summary and delivery details.'],
    ['4.35 Courier workspace','The courier portal includes a dashboard, offers, active deliveries, history, notifications, profile and support. Delivery details display pickup and drop-off information only for the authorized workflow.'],
    ['4.36 Accessibility and language','Interactive controls have labels and keyboard focus styles. The interface supports English and Arabic, including right-to-left layout. Motion preferences and responsive breakpoints should be checked when new screens are added.']]},
  {title:'Testing and results', sections:[
    ['5.1 Verification approach','Use separate buyer, seller, courier and administrator accounts in a local test database. Follow one normal fixed-price order through confirmation, pickup, delivery and receipt. Inspect each role’s view and compare stored records with the displayed states.'],
    ['5.2 Checks performed for this report','The implementation and migration files were inspected. The .NET project built successfully during the recent sidebar work, with existing package vulnerability and nullable warnings. JavaScript syntax checks were also run for the recently edited sidebar scripts. No new full end-to-end run was performed for this report.']],
    table:[['Case','Expected result / evidence'],['T-01','Register and sign in with valid details. Verify Identity cookie and protected page access.'],['T-02','Submit and approve a listing. Verify status and public visibility.'],['T-03','Bid on a live auction, wait for closure and verify the winner.'],['T-04','Place a cash order, prepare pickup, accept offer, verify code and confirm receipt.'],['T-05','Verify an unrelated account cannot read or update another user’s order.'],['T-06','Apply a valid coupon to a fixed-price item and compare quote with stored total.']],
    after:[['5.3 Evidence status','The cases above are a repeatable acceptance checklist, not claimed pass results. Record actual outcomes, timestamps and redacted screenshots after executing them in a disposable environment.']]},
  {title:'Project management', sections:[
    ['6.1 Delivery approach','The repository organizes work by MVC controllers, domain services, data models, migrations and page assets. Changes to a workflow often require coordinated updates to API validation, UI states and database constraints.'],
    ['6.2 Suggested milestones','Start with identity and catalog management, then add moderation and checkout. Extend the order flow with courier assignment and tracking. Add auctions, communication and the assistant. Finish with role-based acceptance checks and documentation review.'],
    ['6.3 Change management','Record the version, date and scope of each documentation update. For schema changes, include a migration and update the entity relationship section. For a new workflow, update the relevant user story, status transitions and acceptance cases.'],
    ['6.4 Risks and dependencies','Local SQL Server, the model runtime and email configuration affect feature availability. Background workers require a running application. Test payment records must remain clearly marked as simulated. Keep secrets out of source control and shared screenshots.']]},
  {title:'Local deployment', sections:[
    ['7.1 Prerequisites','Install the .NET 10 SDK and SQL Server or an accessible SQL Server instance. Use Visual Studio with ASP.NET development support or the dotnet CLI. The optional assistant needs an Ollama-compatible server and the configured model. Email requires a configured provider.'],
    ['7.2 Setup','Open Nostalgia_MVC_2.slnx or Nostalgia_MVC_2.csproj. Configure the NostalgiaDB connection string using local configuration or user secrets. The README describes a local SQL Server connection with Windows authentication. Confirm the target database before applying migrations.'],
    ['7.3 Commands','From the project directory, run dotnet restore, then dotnet ef database update, then dotnet run. The EF CLI tool must be installed at a compatible version. Open the URL printed by the application. Use the configured administrator bootstrap procedure only in the intended environment.'],
    ['7.4 Optional services','Configure Assistant:OllamaBaseUrl and Assistant:OllamaModel for the local assistant. Set JoPacc:DemoEnabled only when demonstrating simulated payments. Configure email delivery securely. For deployment beyond local development, require HTTPS, secure secret storage, backups and durable data-protection keys.']]},
  {title:'User guide', sections:[
    ['7.5 Buyer','Sign in, browse categories or search, and open an item. Choose Purchase Now or place an eligible auction bid. Review the delivery address and total, then confirm checkout. Follow the order in My Orders and confirm receipt after the courier delivers.'],
    ['7.6 Seller','Open Sell with us, enter item details and photos, and submit for review. After approval, follow new orders in the selling view. Arrange pickup, provide contact and location details, and start preparation. Share the pickup code with the assigned courier at handover.'],
    ['7.7 Courier','Open the courier workspace and review offers. Accept an available assignment, mark arrival, verify the seller’s pickup code, then start delivery. At the buyer’s location, record delivery and cash collection when applicable.'],
    ['7.8 Administrator','Sign in with an authorized administrator account. Review pending listings and manage users, auctions and courier accounts. Inspect orders and delivery assignments, and review feedback or contact messages. Use filters to locate the relevant record.']]},
  {title:'Conclusion and future work', sections:[
    ['8.1 Conclusion','Nostalgia brings resale discovery, transactions and coordinated delivery into a shared marketplace. Its main design combines role-based interfaces with server-side validation and persistent records. The assistant adds a conversational way to find guidance and authorized information.'],
    ['8.2 Current limitations','The JoPACC flow is a local simulation. Card or wallet settlement requires a real provider integration. Email and AI depend on external services being configured. Delivery tracking records milestones and locations rather than continuous GPS. The report does not establish production readiness or independent usability results.'],
    ['8.3 Future work','Possible improvements include a production payment provider with verified callbacks and reconciliation, monitoring for background workers, automated integration tests, accessibility checks in both languages, and deployment hardening. Prioritize changes through acceptance criteria and update the data model as needed.'],
    ['8.4 Maintaining this document','Update the report when a feature, role, API contract or migration changes. Re-run relevant acceptance cases and record evidence. Keep version history and remove private data before sharing screenshots.']]},
  {title:'API reference', table:[
    ['Area','Representative routes under /api'],['Identity','POST /auth/register, POST /auth/login, GET /auth/me'],['Catalog','GET /categories, GET /listings, GET /listings/{id}'],['Favorites','GET /users/me/favorites, PUT or DELETE /users/me/favorites/{listingId}'],['Auctions','GET /auctions, GET /auctions/{id}, POST /auctions/{id}/bids'],['Checkout','POST /checkout/quote, POST /orders, GET /orders/{id}/tracking'],['Fulfillment','POST /orders/{id}/preparation, PUT /orders/{id}/pickup'],['Courier','GET /courier/dashboard, GET /courier/offers, GET /courier/deliveries'],['Notifications','GET /users/me/notifications, GET /users/me/notifications/preview'],['Payments','GET /payments/methods, POST /payments/orders/{orderId}/simulate'],['Assistant','POST /assistant/chat'],['Admin','GET /admin/dashboard, GET /admin/users, GET /admin/listings']],
    after:[['9.1 Contract notes','Protected calls use the Identity cookie. Unsafe requests require the configured anti-forgery token. Refer to the controller attributes and docs/API.md for complete route definitions and payloads. Route availability depends on authentication and configuration.']]},
  {title:'Data and terminology', sections:[
    ['9.2 Glossary','Listing: a seller’s item record. Bid: an offer within an auction. Order: the buyer’s transaction record. Delivery: the fulfillment record. Pickup code: a short-lived verification value used at seller handover. Notification: a user-specific event message. JOD: Jordanian dinar.'],
    ['9.3 Status vocabulary','Listing status covers review and publication. Auction status includes pending approval, active or live, paused and ended. Order and delivery statuses are separate fields. Typical milestones include Order Confirmed, Preparing, Courier Assigned, Picked Up, Out for Delivery and Completed.'],
    ['9.4 Schema maintenance','Models/Entities.cs defines business entities. Data/ApplicationDbContext.cs configures relationships, indexes and constraints. Migrations contains the schema history and model snapshot. Database/Reference/NostalgiaDB.sql is a reference artifact; use EF migrations for schema updates.']]},
  {title:'References and handover', sections:[
    ['9.5 Source references','README.md — local setup and scope. Program.cs — service registration, authentication and middleware. Controllers/ — API contracts and authorization. Services/ — auction, delivery, email, assistant and pickup workflows. Views/Pages and wwwroot/legacy — interface pages and assets.'],
    ['9.6 Supporting material','docs/API.md — route overview. docs/jopacc-sandbox.md — local payment simulation. Migrations/ — schema history. Models/Validation/JordanianMobileAttribute.cs — mobile validation. Data/AdminBootstrapper.cs — administrator initialization.'],
    ['9.7 Handover checklist','Confirm the target environment and migration state. Run the role-based acceptance checklist. Capture redacted screens for the intended submission. Verify email and assistant availability if demonstrating them. Record known limitations and the current version.'],
    ['9.8 Document control','Version 1.0 is the initial project documentation. Maintain the editable Word document and its generation source alongside the project. Replace placeholder submission details and add verified test evidence before formal handover.']]}
];

const p=(text, opts={})=>new Paragraph({children:[new TextRun({text, color:opts.color||ink, size:opts.size||22, bold:opts.bold||false})], spacing:{after:opts.after??110, line:300},...opts.paragraph});
const h=(text,level=2)=>new Paragraph({text,heading:level===1?HeadingLevel.HEADING_1:HeadingLevel.HEADING_2,spacing:{before:level===1?0:145,after:90},keepNext:true});
const diagrams=require('./documentation-diagrams.cjs');
for(const d of diagrams) pages.push({title:d.title+' — Diagram',diagram:d});
const children=[];
const page=()=>children.push(new Paragraph({children:[new PageBreak()]}));
const table=rows=>new Table({width:{size:9300,type:WidthType.DXA},columnWidths:[2450,6850],rows:rows.map((row,i)=>new TableRow({cantSplit:true,children:row.map((v,j)=>new TableCell({width:{size:j?6850:2450,type:WidthType.DXA},shading:{type:ShadingType.CLEAR,fill:i===0?ink:i%2?pale:white},margins:{top:75,bottom:75,left:110,right:110},children:[p(v,{size:19,bold:i===0,color:i===0?white:ink,after:30})]}))}))});
children.push(p('GRADUATION PROJECT DOCUMENTATION',{size:20,bold:true,color:gold,after:420}));
children.push(p('Build  •  Document  •  Demonstrate',{size:20,color:'F58220',after:200}));
children.push(p('Nostalgia',{size:72,bold:true,after:100}));
children.push(p('Marketplace system documentation',{size:32,color:gold,after:300}));
children.push(p('A marketplace for discovering pre-owned items, running auctions and coordinating delivery from seller to buyer.',{size:26,after:450}));
children.push(table([['Project information','Details'],['Project title','Nostalgia'],['Project type','Marketplace web application'],['Report version','1.0'],['Prepared for','Project review and handover'],['Document date','23 December 2026'],['Status','Initial technical documentation']]));
page();
children.push(h('Contents',1));
children.push(p('The report follows the marketplace from its purpose and requirements through implementation, verification and local handover.',{color:muted}));
children.push(table([['Section','Page'],...pages.map((s,i)=>[s.title,String(i+4)])]));
let tableNumber=0;
for(const item of pages){
  page(); children.push(h(item.title,1));
  if(item.diagram){
    children.push(new Paragraph({alignment:AlignmentType.CENTER,spacing:{before:180,after:150},children:[new ImageRun({type:'png',data:item.diagram.data,transformation:{width:610,height:346}})]}));
    children.push(p('Figure '+(diagrams.indexOf(item.diagram)+1)+' — '+item.title,{bold:true,color:gold}));
    children.push(p(item.diagram.caption,{color:muted}));
  }
  for(const [a,b] of item.sections||[]) children.push(h(a),p(b));
  if(item.table) {
    children.push(p('Table '+(++tableNumber)+' — '+item.title,{bold:true,color:gold,after:55}));
    children.push(table(item.table));
  }
  if(item.flow){children.push(h('Workflow')); for(let i=0;i<item.flow.length;i++) children.push(p(String(i+1).padStart(2,'0')+'   '+item.flow[i],{color:i%2?ink:gold,bold:true,after:65}));}
  for(const [a,b] of item.after||[]) children.push(h(a),p(b));
}
const doc=new Document({
  creator:'Nostalgia Project',title:'Nostalgia — Project Documentation',description:'Marketplace system documentation, version 1.0',
  styles:{default:{document:{run:{font:'Calibri',size:22,color:ink},paragraph:{spacing:{after:110}}},heading1:{run:{font:'Calibri',size:36,bold:true,color:ink},paragraph:{spacing:{before:0,after:190},keepNext:true}},heading2:{run:{font:'Calibri',size:25,bold:true,color:gold},paragraph:{spacing:{before:145,after:90},keepNext:true}}}},
  sections:[{properties:{page:{size:{width:11906,height:16838},margin:{top:1120,bottom:1050,left:1300,right:1300}}},headers:{default:new Header({children:[p('NOSTALGIA  /  PROJECT DOCUMENTATION',{size:17,color:gold,bold:true,after:0})]})},footers:{default:new Footer({children:[new Paragraph({alignment:AlignmentType.RIGHT,children:[new TextRun({text:'Nostalgia  ·  v1.0     |     ',size:17,color:muted}),new TextRun({children:[PageNumber.CURRENT],size:17,color:muted})]})]})},children}]
});
Packer.toBuffer(doc).then(buf=>fs.writeFileSync(path.join(__dirname,'Nostalgia_Documentation_Template_Aligned.docx'),buf));
