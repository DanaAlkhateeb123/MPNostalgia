<div align="center">

<picture><source media="(prefers-color-scheme: dark)" srcset="Nostalgia_MVC/docs/screenshots/nostalgia-logo-dark.svg"><img src="Nostalgia_MVC/docs/screenshots/nostalgia-logo-light.svg" alt="Nostalgia" width="220"></picture>

<br><br>

<img src="https://img.shields.io/badge/.NET-10-8A5A4A?style=for-the-badge&labelColor=2C1715" alt=".NET 10">
<img src="https://img.shields.io/badge/Database-SQL_Server-8A5A4A?style=for-the-badge&labelColor=2C1715" alt="SQL Server">
<img src="https://img.shields.io/badge/Auctions-Live-B89A62?style=for-the-badge&labelColor=2C1715" alt="Live auctions">
<img src="https://img.shields.io/badge/Languages-Arabic_%2B_English-B89A62?style=for-the-badge&labelColor=2C1715" alt="Arabic and English">

<br>

**[Project files](#-project-files)** · **[Live auctions](#-live-auctions)** · **[Features](#-features)** · **[Run it locally](#-run-it-locally)**

<br>

<img src="Nostalgia_MVC/docs/screenshots/hero.webp" alt="The moving Nostalgia home page: discover, buy, sell, vintage, antiques and auctions" width="100%">

</div>

<div align="center"><img src="Nostalgia_MVC/docs/screenshots/divider.svg" alt="" width="70%"></div>

## 📄 Project files

| File | What is inside | Download |
|---|---|---|
| **Documentation** (Word) | Requirements, system design, database diagrams, testing and user guides | [Nostalgia_Documentation.docx](Nostalgia_MVC/docs/Nostalgia_Documentation_Dana_Complete.docx) |
| **Presentation** (PDF) | 8 slides that explain the idea, the main features and the business model | [Nostalgia_Presentation.pdf](Nostalgia_MVC/docs/Nostalgia_Presentation_EN.pdf) |

For developers: [API routes](Nostalgia_MVC/docs/API.md) · [Developer guide](Nostalgia_MVC/README.md)

## 💡 The idea

A piece does not lose its value when its first owner lets it go. That is where its next story begins.

Nostalgia lets people buy at a fixed price, bid in live auctions, or sell what they no longer use. A courier then carries the item from the seller to the buyer, and everyone can follow the order.

## 🔨 Live auctions

<img src="Nostalgia_MVC/docs/screenshots/auction-room.jpg" alt="Live auction room with a countdown, the current bid and bid buttons" width="100%">

- **Real-time room:** bids and the countdown update for everyone at once.
- **Automatic bids:** set a maximum, and the system bids up to it for you.
- **Fair ending:** a late bid adds two more minutes.
- **A real finish:** the gavel falls with sound, and the winner has 72 hours to check out.

<img src="Nostalgia_MVC/docs/screenshots/live-auctions.jpg" alt="The auctions page with a featured gramophone and four live auctions" width="100%">

<div align="center"><img src="Nostalgia_MVC/docs/screenshots/divider.svg" alt="" width="70%"></div>

## ✨ Features

Click a role to see what it can do.

<details open>
<summary><b>🛍️ Buyer</b></summary>

- Search and save favorites
- Buy at a fixed price or bid
- Track orders and rate sellers

</details>

<details>
<summary><b>🏷️ Seller</b></summary>

- List items with photos
- Set a price or start an auction
- Prepare orders for pickup

</details>

<details>
<summary><b>🚚 Courier</b></summary>

- Accept deliveries
- Collect items with a 6-digit code
- Update the delivery status

</details>

<details>
<summary><b>🛡️ Admin</b></summary>

- Review listings
- Manage users, orders and deliveries
- Read reports

</details>

**Also included**

- An assistant that answers in Arabic and English, based on the person's role and their own data
- Full Arabic and English interface
- Email confirmation and optional Google sign-in
- Cash on delivery, plus a CliQ demo that never moves real money

## 🖼️ A look inside

<table>
<tr>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/explore.jpg" alt="Ten categories to explore"></td>
<td width="50%"><img src="Nostalgia_MVC/docs/screenshots/listing-create.png" alt="The form for selling an item"></td>
</tr>
<tr>
<td align="center"><em>Explore ten categories</em></td>
<td align="center"><em>Sell your own item</em></td>
</tr>
</table>

<sub>Auction screenshots use sample data.</sub>

<div align="center"><img src="Nostalgia_MVC/docs/screenshots/divider.svg" alt="" width="70%"></div>

## 📦 How an order moves

```mermaid
flowchart LR
    A[Seller lists an item] --> B[Admin reviews it]
    B --> C[Buyer orders or wins]
    C --> D[Courier picks it up with a code]
    D --> E[Buyer receives it and pays]
    E --> F[Buyer confirms and rates]
```

## 💰 Business model

- Listing an item is free.
- Nostalgia keeps **5%** of the item price from each sale.
- The buyer pays a delivery fee of **2 to 5 JOD**, based on distance and shown before ordering.

## 🧰 Built with

| Part | Technology |
|---|---|
| Backend | ASP.NET Core MVC (.NET 10), ASP.NET Core Identity |
| Database | SQL Server, Entity Framework Core 10 (Code First) |
| Frontend | Razor views, HTML, CSS, vanilla JavaScript |
| Live updates | Server-Sent Events |
| Assistant | A local model through [Ollama](https://ollama.com) |

## 🚀 Run it locally

<details>
<summary><b>Show the steps</b></summary>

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

</details>

## 📁 Project structure

<details>
<summary><b>Show the folders</b></summary>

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

</details>

---

<div align="center">

Graduation project by **Dana Alkhateeb**

</div>
