# 🚀 Job Application Tracker

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Prisma](https://img.shields.io/badge/Prisma-7.8.0-2D3748)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-Neon-blue)
![License](https://img.shields.io/badge/License-MIT-yellow.svg)

A full-stack Kanban-style job application tracker with AI-powered application kit generation. Add jobs from a URL or pasted text, drag them through pipeline stages, and let Gemini generate a tailored cover letter, resume bullets, interview questions, and company brief — all in one place.

## 🌐 Live Demo

🔗 **Live Application:** https://job-application-tracker-js.vercel.app

---

## ✨ Features

* 📋 Kanban-style job application board
* 🔄 Drag-and-drop job tracking using dnd-kit
* 🌐 Add jobs from URLs or pasted descriptions
* 🤖 AI-powered application kit generation using Google Gemini
* 📝 Tailored cover letter generation
* 💼 Resume bullet point generation
* 🎤 Interview question prediction
* 🏢 Company brief generation
* 📄 Resume upload and parsing (PDF & DOCX)
* 🔐 JWT Authentication with bcrypt password hashing
* 🗄️ PostgreSQL database powered by Neon
* ⚡ Prisma ORM
* 🔔 Toast notifications
* 📱 Responsive design

---

## 🛠️ Tech Stack

| Layer          | Technology                     |
| -------------- | ------------------------------ |
| Framework      | Next.js 16 (App Router)        |
| Language       | TypeScript                     |
| Styling        | Tailwind CSS v4                |
| Database       | PostgreSQL (Neon Serverless)   |
| ORM            | Prisma 7                       |
| AI             | Google Gemini 2.5 Flash        |
| Authentication | JWT + bcrypt                   |
| Drag & Drop    | dnd-kit                        |
| Resume Parsing | pdf-parse, mammoth             |
| Testing        | Vitest + React Testing Library |
| Deployment     | Vercel                         |

---

## 📦 Installation

### Clone the Repository

```bash
git clone https://github.com/Pranav-Rewale/job-application-tracker.git
cd job-application-tracker
```

### Install Dependencies

```bash
npm install
```

### Configure Environment Variables

Create a `.env` file in the project root:

```env
DATABASE_URL="your-neon-postgresql-url"
JWT_SECRET="your-secret-key"
GEMINI_API_KEY="your-gemini-api-key"
```

### Run Database Migrations

```bash
npx prisma migrate deploy
```

### Generate Prisma Client

```bash
npx prisma generate
```

### Start Development Server

```bash
npm run dev
```

Visit:

```text
http://localhost:3000
```

---

## 🚀 Usage

### Add a Job

* Click **Add Job**
* Paste a Job URL or Job Description
* AI extracts:

  * Title
  * Company
  * Location
  * Description

### Move Jobs Through Pipeline

Track jobs across:

```text
Wishlist → Applied → Interviewing → Offer
```

or

```text
Wishlist → Applied → Rejected
```

Changes are saved automatically.

### Generate AI Application Kit

1. Go to **Profile**
2. Upload Resume (PDF/DOCX)
3. Open a Job Card
4. Select **Kit**
5. Click **Generate Kit**

The app generates:

* Cover Letter
* Resume Bullets
* Interview Questions
* Company Brief

---

## ⚙️ Environment Variables

| Variable       | Description                        |
| -------------- | ---------------------------------- |
| DATABASE_URL   | Neon PostgreSQL connection string  |
| JWT_SECRET     | Secret used for JWT authentication |
| GEMINI_API_KEY | Google Gemini API Key              |

---

## 📜 Available Scripts

```bash
npm run dev
npm run build
npm run start
npm run lint
npx vitest --run
```

---

## 📁 Project Structure

```text
.
├── app/
│   ├── (app)/
│   ├── (auth)/
│   └── api/
├── components/
├── lib/
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── public/
├── tests/
├── types/
└── .env.example
```

---

## 🤝 Contributing

Contributions are welcome.

1. Fork the repository

2. Create a feature branch

```bash
git checkout -b feature/your-feature
```

3. Commit your changes

```bash
git commit -m "Add new feature"
```

4. Push your branch

```bash
git push origin feature/your-feature
```

5. Open a Pull Request

---

## 👨‍💻 Created By

### Pranav Rewale

* GitHub: https://github.com/Pranav-Rewale
* LinkedIn: https://linkedin.com/in/pranavrewale-7590b925b

---

## ⭐ Support

If you found this project useful, please consider giving it a **Star ⭐** on GitHub.

### Give a Star Here

⭐ https://github.com/Pranav-Rewale/job-application-tracker

Your support helps improve the project and motivates future development.

---

## 📄 License

This project is licensed under the MIT License.
