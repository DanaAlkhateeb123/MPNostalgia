<div align="center">

# Nostalgia

### *Old finds. New stories.*

A Jordanian marketplace for pre-loved items, vintage finds and live auctions.

![.NET 10](https://img.shields.io/badge/.NET-10-432421?style=flat-square&logo=dotnet&logoColor=EAD7AD)
![SQL Server](https://img.shields.io/badge/SQL_Server-EF_Core_10-8A5A4A?style=flat-square)
![JavaScript](https://img.shields.io/badge/JavaScript-Vanilla-B89A62?style=flat-square&logo=javascript&logoColor=2C1715)
![Languages](https://img.shields.io/badge/Languages-English_%7C_العربية-432421?style=flat-square)

<img src="Nostalgia_MVC/docs/screenshots/home.jpg" alt="Nostalgia home page" width="100%">

</div>

<div align="center">

**[Presentation](#presentation)** · **[Documentation](#documentation)** · **[Features](#features)** · **[Run it locally](#run-it-locally)**

</div>

## The idea

A piece does not lose its value when its first owner lets it go. That is where its next story begins.

Nostalgia lets people buy at a fixed price, bid in live auctions, or sell what they no longer use. A courier then carries the item from the seller to the buyer, and everyone can follow the order.

## Live auctions

<img src="Nostalgia_MVC/docs/screenshots/auction-room.jpg" alt="Live auction room with a countdown, the current bid and bid buttons" width="100%">

- **Real-time room:** bids and the countdown update for everyone at once.
- **Automatic bids:** set a maximum, and the system bids up to it for you.
- **Fair ending:** a late bid adds two more minutes.
- **A real finish:** the gavel falls with sound, and the winner has 72 hours to check out.

## Features

| Role | What they can do |
|---|---|
| **Buyer** | Search, save favorites, buy or bid, track orders, rate sellers |
| **Seller** | List items with photos, set a price or start an auction, prepare orders |
| **Courier** | Accept deliveries, collect items with a 6-digit code, update the status |
| **Admin** | Review listings, manage users, orders and deliveries, read reports |

**Also included**

- An assistant that answers in Arabic and English, based on the person's role and their own data
- Full Arabic and English interface
- Email confirmation and optional Google sign-in
- Cash on delivery, plus a CliQ demo that never moves real money

<table>
<tr>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/explore.jpg" alt="Ten categories to explore"></td>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/live-auctions.jpg" alt="List of live auctions"></td>
</tr>
<tr>
<td align="center"><em>Explore ten categories</em></td>
<td align="center"><em>Browse live auctions</em></td>
</tr>
</table>

<sub>Screenshots use sample data.</sub>

## How an order moves

```mermaid
flowchart LR
    A[Seller lists an item] --> B[Admin reviews it]
    B --> C[Buyer orders or wins]
    C --> D[Courier picks it up with a code]
    D --> E[Buyer receives it and pays]
    E --> F[Buyer confirms and rates]
```

## Business model

- Listing an item is free.
- Nostalgia keeps **5%** of the item price from each sale.
- The buyer pays a delivery fee of **2 to 5 JOD**, based on distance and shown before ordering.

## Presentation

Eight slides that cover the idea, the goal, what makes Nostalgia different, the main features and the business model.

**[Open the presentation (PDF)](Nostalgia_MVC/docs/Nostalgia_Presentation_EN.pdf)**

<table>
<tr>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/slide-1.jpg" alt="Slide 1: Nostalgia cover"></td>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/slide-5.jpg" alt="Slide 5: What makes it different"></td>
</tr>
<tr>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/slide-6.jpg" alt="Slide 6: Live auctions"></td>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/slide-8.jpg" alt="Slide 8: Business Model Canvas"></td>
</tr>
</table>

## Documentation

**[Download the full project documentation (Word)](Nostalgia_MVC/docs/Nostalgia_Documentation_Dana_Complete.docx)**

| Part | What it covers |
|---|---|
| Overview | The problem, the solution, scope and objectives |
| Requirements | Roles, functional requirements and user stories |
| Design | System architecture, data model and relationships |
| Features | Accounts, listings, auctions, checkout, delivery and the assistant |
| Testing | How the project was checked, and the results |
| Guides | Local setup, and a user guide for each role |

For developers: [API routes](Nostalgia_MVC/docs/API.md) · [Developer guide](Nostalgia_MVC/README.md)

## Built with

| Part | Technology |
|---|---|
| Backend | ASP.NET Core MVC (.NET 10), ASP.NET Core Identity |
| Database | SQL Server, Entity Framework Core 10 (Code First) |
| Frontend | Razor views, HTML, CSS, vanilla JavaScript |
| Live updates | Server-Sent Events |
| Assistant | A local model through [Ollama](https://ollama.com) |

## Run it locally

You need the [.NET 10 SDK](https://dotnet.microsoft.com/download), SQL Server and the EF Core tool (`dotnet tool install --global dotnet-ef`).

1. Clone the project:

   ```bash
   git clone https://github.com/DanaAlkhateeb123/MPNostalgia.git
   cd MPNostalgia/Nostalgia_MVC
   ```

2. Check the connection string in `appsettings.json`. It uses `NostalgiaDB` on `localhost` with Windows authentication.

3. Create the database and start the site:

   ```bash
   dotnet ef database update
   dotnet run
   ```

4. Open `http://localhost:5255`.

**Optional: the assistant.** Install Ollama and download the model. The rest of the site works without it.

```bash
ollama pull qwen3.5:9b
```

The administrator account, Google sign-in and other settings are explained in the [developer guide](Nostalgia_MVC/README.md).

## Project structure

```text
Nostalgia_MVC/
├── Controllers/      Pages and API endpoints
├── Services/         Auctions, delivery, email and the assistant
├── Models/           Database entities
├── Data/             Database context and roles
├── Migrations/       Database changes
├── Views/Pages/      Razor pages
├── wwwroot/legacy/   Styles, scripts and images
└── docs/             API list, documentation and screenshots
```

---

<div align="center">

Graduation project by **Dana Alkhateeb**

</div>
