# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Sign-in CAPTCHA

Sign-in uses a custom canvas CAPTCHA with randomly generated characters and a refresh control. No CAPTCHA package or paid service is required.

The text is checked in the browser before requesting an OTP. This client-side check can be bypassed and is not sufficient protection against automated abuse; production authentication should generate and validate CAPTCHA challenges on the server.

## Request workflow

New requests receive an impact score out of 100. Business impact contributes up to 45 points, affected users contribute 15 points for a department or 30 for company-wide, and urgency contributes 5, 15, or 25 points. Scores below 50 suggest Minor, 50-74 suggest Moderate, and 75 or higher suggest Major. The suggested scope maps to the existing Low/Medium/High priority field.

Requests progress through Submitted, Approved, Assigned, In Development, In Testing, and Completed. A Supervisor must complete all three QA checks before confirming completion. Stage events and impacted-system tags are saved with requests in browser local storage. Older saved requests remain available, but their earlier stage dates cannot be reconstructed.

The workload view counts assigned, non-completed requests; five active tasks is the heavy-load threshold and the displayed planning capacity per developer. Major requests have a 48-hour approval SLA and a 5-day delivery SLA; Moderate requests have a 4-day approval SLA and a 10-day delivery SLA. Delivery time starts at approval. No SLA is set for Minor requests because no Minor-tier target has been defined. Overdue active requests are surfaced on the dashboard, in the request list, and in the active-queue notifications.

## Demo authentication

In development, demo accounts are stored in browser local storage under `fts.auth.accounts`; clear them with `localStorage.removeItem("fts.auth.accounts")` in the browser console. The first demo sign-in seeds these credentials:

| Role | Email | Password |
| --- | --- | --- |
| Project Manager | `project.manager@omnicontact.biz` | `FtS-Manager-2026!` |
| Supervisor | `eunice.chikondo@omnicontact.biz` | `FtS-Supervisor-2026!` |
| Project Leader | `anesu@econet.co.zw` | `FtS-Leader-2026!` |
| Developer | `developer.demo@econet.co.zw` | `FtS-Developer-2026!` |

New demo registrations are checked against the synthetic employee roster in `src/data/demoCompanyDirectory.js` and limited to the Developers of Projects department. These credentials and roster entries are test data and must be replaced with company-directory and authentication APIs before real use. Only `@omnicontact.biz` and `@econet.co.zw` email addresses are accepted. Phone and OTP are optional. This client-side store is for demonstration only; production authentication and department enforcement must happen on a trusted server.
In development, register a demo account before signing in. The account form offers the local directory profiles and lets you choose a demo role. On sign-in, the role selector can switch among Developer, Project Leader, Supervisor, and Project Manager after the email and password are verified. This role preview is available only in local development; production roles must come from the authentication API. Supervisors and Project Managers have read-only oversight access; Project Leaders handle approvals, assignments, progress, and QA completion. Demo accounts are stored in browser local storage under `fts.auth.accounts`; clear them with `localStorage.removeItem("fts.auth.accounts")` in the browser console. Registration checks the synthetic employee roster in `src/data/demoCompanyDirectory.js` and allows only the Developers of Projects department. The roster entries are test data and must be replaced with a company-directory API before real use. Only `@omnicontact.biz` and `@econet.co.zw` email addresses are accepted. Phone and OTP are optional. This client-side store is for demonstration only; production authentication and department enforcement must happen on a trusted server.
