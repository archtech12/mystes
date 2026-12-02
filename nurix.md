# NURIX SOLUTIONS — COMPLETE CORPORATE WEBSITE & DIGITAL BUSINESS PLATFORM

Act as a senior software architect, full-stack developer, UI/UX designer, and enterprise systems consultant.

I want to build a professional, modern and commercially impressive digital platform for my registered company, **NURIX SOLUTIONS**.

This is not just a simple company portfolio website. It should become the company's main digital presence and provide a foundation for managing customers, services, projects, quotations, software products and licensing.

## 1. COMPANY IDENTITY

Business name: NURIX SOLUTIONS

Nature of business: Technology, Software, ICT Infrastructure and Digital Solutions.

Business location and initial target market: Kano, Nigeria, with the ability to serve customers across Nigeria.

Our target customers include:
- Individuals.
- Schools and educational institutions.
- Small and medium-sized businesses.
- Corporate organisations.
- Government institutions.
- Hospitals.
- Hotels.
- Retail businesses.
- Other institutional clients.

### Company positioning

Position Nurix Solutions as an ICT solutions, technology infrastructure and software company.

The company must not appear to be exclusively a CCTV installation business or exclusively a software development company.

Its identity should communicate competence across technology infrastructure, equipment supply, software and professional ICT services.

## 2. CORPORATE WEBSITE

Build a complete responsive company website with the following navigation:

- Home
- About Us
- Services
- Products
- Projects
- Request a Quote
- Contact
- Customer Portal

### Homepage

Create a premium, modern corporate homepage with:

- Professional hero section.
- Strong company introduction.
- Clear explanation of what Nurix Solutions does.
- Featured services.
- Featured software products.
- Selected projects and case studies.
- Why customers should choose Nurix Solutions.
- Target industries.
- Customer testimonials section, without fabricated testimonials.
- Strong quotation and contact calls to action.
- Professional footer with company contact information.

The visual identity should communicate trust, professionalism, technical expertise and institutional credibility.

Use a consistent design system, modern typography, appropriate icons, subtle animations and carefully selected imagery.

Avoid generic template aesthetics, excessive animations, oversized empty spaces and unnecessary visual clutter.

## 3. OUR SIX BUSINESS DIVISIONS

Create dedicated service pages for the following divisions.

### Division 1: Security & Surveillance Solutions

Services:
- CCTV camera supply and installation.
- Indoor and outdoor surveillance.
- DVR/NVR configuration.
- Remote mobile monitoring.
- Security system upgrades.
- CCTV maintenance and troubleshooting.

Customer action: Request a CCTV site inspection or quotation.

### Division 2: Computer Sales & IT Equipment

Services:
- Laptop sales.
- Desktop computers.
- Printers and scanners.
- Computer accessories.
- Routers and switches.
- IT equipment supply.
- Institutional equipment procurement.

Customer action: Request product information or an equipment quotation.

Do not fabricate product availability, inventory or prices.

### Division 3: Networking & Internet Solutions

Services:
- LAN installation.
- Structured cabling.
- Router and switch configuration.
- Office and school networking.
- Wi-Fi coverage extension.
- Network troubleshooting.
- Starlink supply and installation.
- Managed connectivity and hotspot infrastructure.

Customer action: Request a network assessment or installation quotation.

### Division 4: ICT Maintenance & Technical Support

Services:
- Laptop and desktop repairs.
- Operating system installation.
- Software installation.
- Hardware troubleshooting.
- Computer maintenance.
- CCTV maintenance.
- IT support contracts.

Customer action: Submit a technical service request.

### Division 5: Software Development & Digital Solutions

Services:
- Business software development.
- School management systems.
- Retail and wholesale ERP/POS systems.
- Custom web applications.
- Website development.
- Digital platforms.
- Business process automation.
- Software consulting.

Feature existing products such as:
- Smart Trade ERP System (STES).
- SmartSchool Manager.

Customer action: Request software demonstrations or custom software development.

### Division 6: ICT Projects, Procurement & Institutional Services

Services:
- School computer laboratories.
- Office ICT infrastructure.
- Institutional networking.
- Computer and equipment procurement.
- Technology deployment.
- Large-scale ICT projects.
- Institutional software implementation.

Customer action: Submit an institutional project enquiry.

## 4. CUSTOMER ENQUIRY AND QUOTATION MANAGEMENT

This is a major business requirement.

Build a functional quotation and service-request system.

Customers should be able to select a service and submit a request.

Create service-specific forms.

Examples:

CCTV:
- Property type.
- Installation location.
- Number of cameras, if known.
- Indoor/outdoor requirements.
- Additional requirements.

Computer supply:
- Equipment type.
- Specifications.
- Quantity.
- Budget range.
- Delivery location.

Networking:
- Property or organisation type.
- Number of rooms or buildings.
- Estimated number of connected devices.
- Network coverage requirements.

Technical support:
- Device type.
- Problem description.
- Service location.
- Preferred service date.

Software development:
- Organisation type.
- Project description.
- Required functionality.
- Budget range, if available.
- Expected timeline.

Institutional projects:
- Institution name.
- Project category.
- Project scope.
- Location.
- Estimated budget.
- Supporting documents, where necessary.

Every enquiry must be saved in the backend and made available in the private administration dashboard.

Do not display fabricated quotations or automatically invent prices.

## 5. CUSTOMER PORTAL AND STES LICENSING INTEGRATION

The licensing portal must be part of the official Nurix Solutions website.

It must not become an unrelated standalone website with a separate company identity.

Integrate the existing STES licensing platform.

Inspect its current implementation before making architectural decisions.

The customer portal should support:

- Customer registration and optional accountless activation.
- Business information.
- STES subscription information.
- Device registration and management.
- Individual device licence seats.
- Licence activation.
- Offline `.stes-req` request and `.stes-lic` response workflows.
- Subscription renewal.
- Payment history.
- Support requests.
- Licence status and expiry information.

### Administration

Provide a restricted licensing administration interface for:
- Customer management.
- Business management.
- Subscription management.
- Licence issuance.
- Device seat management.
- Suspension and revocation.
- Payment verification.
- Audit logs.

Preserve existing working Ed25519 signature verification and offline activation.

Never expose the private signing key in frontend code, public website files or browser requests.

Keep the licensing database separate from STES customer business databases.

## 6. PRIVATE NURIX BUSINESS MANAGEMENT DASHBOARD

Create a separate, secure internal dashboard for managing the company's operations.

This is different from the STES licensing administration interface.

The dashboard should support:

### Enquiry Management
- View incoming enquiries.
- Assign enquiries to staff.
- Track enquiry status.
- Record customer communication.
- Convert qualified enquiries into quotations.

### Quotation Management
- Create professional quotations.
- Add products, labour and installation charges.
- Apply discounts where authorised.
- Set quotation validity.
- Generate PDF quotations.
- Track sent, accepted, rejected and expired quotations.

### Customer Management
- Customer records.
- Organisations and institutions.
- Contact information.
- Service history.
- Quotation history.
- Project history.

### Project Management
- Create projects.
- Assign technicians and staff.
- Record project scope.
- Track procurement.
- Track installation progress.
- Record milestones.
- Record completion and handover.
- Attach project documents and photographs.

### Procurement Management
- Record equipment requirements.
- Record suppliers.
- Track purchase orders.
- Track procurement costs.
- Track deliveries.
- Associate procurement with projects.

### Payment Management
- Record customer deposits.
- Track outstanding balances.
- Record payments.
- Generate payment receipts.
- Track project financial status.

### Maintenance and Support
- Record maintenance requests.
- Assign technicians.
- Track service status.
- Maintain service history.
- Manage support contracts.

### Dashboard Overview

Display real metrics from the actual database:
- New enquiries.
- Pending quotations.
- Accepted quotations.
- Active projects.
- Completed projects.
- Outstanding customer balances.
- Pending maintenance jobs.

Never use fabricated figures or dummy business transactions in production.

## 7. USER ROLES AND ACCESS CONTROL

Design a role-based access system.

Possible roles:
- Company Owner / Super Administrator.
- Operations Manager.
- Sales Officer.
- Project Manager.
- Procurement Officer.
- Accountant.
- Technician.
- Support Staff.
- Viewer / Auditor.

Permissions must be enforced by the backend, not merely hidden in the frontend.

Keep company operations permissions separate from STES customer licensing permissions.

## 8. TECHNICAL ARCHITECTURE

Before choosing or changing technologies, inspect the existing repositories and available code.

Do not assume the company website or licensing portal already uses a particular framework.

Recommend a maintainable architecture that supports:

- Responsive public website.
- Secure customer portal.
- Private administration dashboard.
- Licensing API.
- Business operations API.
- Central database.
- Secure file storage.
- PDF quotation and invoice generation.
- Future payment integrations.
- Future mobile application access.

Keep business operations, licensing, customer data and STES local business data logically separated.

Use secure authentication, password hashing, authorization, validation, audit logging, backups and HTTPS.

## 9. DESIGN AND USER EXPERIENCE

I want a premium, professional corporate platform.

The interface should:
- Be responsive on desktop, tablet and mobile.
- Use a consistent design system.
- Have excellent navigation.
- Use Tailwind CSS if compatible with the existing architecture.
- Have polished forms, tables, dashboards and dialogs.
- Provide useful loading, error, empty and success states.
- Be accessible and keyboard-friendly.
- Avoid unnecessary complexity.

The public website should feel like an established ICT company capable of serving institutional and corporate customers.

The internal dashboard should be compact, information-rich and operationally efficient.

## 10. IMPLEMENTATION APPROACH

Do not attempt to build everything blindly in one operation.

Work in stages:

**Phase 1:** Inspect repositories, existing licensing portal and available company assets. Produce architecture and implementation plan.

**Phase 2:** Build the corporate website and public service pages.

**Phase 3:** Implement customer enquiries and quotation workflows.

**Phase 4:** Integrate the STES licensing portal.

**Phase 5:** Implement the private business management dashboard.

**Phase 6:** Security testing, integration testing and deployment preparation.

After each phase, report actual implementation status and test results.

Do not fabricate completed functionality.

Do not break existing STES activation or licensing functionality.

Do not duplicate existing systems unnecessarily.

Do not start Phase 2 until the Phase 1 architecture and repository assessment have been presented for review.

## FINAL OBJECTIVE

Deliver a unified digital business platform for NURIX SOLUTIONS.

A customer should be able to discover our company, explore CCTV installation, computer sales, networking, Starlink, technical support, software development and institutional ICT services, submit an enquiry, receive a quotation and engage Nurix Solutions.

Existing STES customers should also be able to access their licensing and subscription portal through the same company website.

Internally, the company should have a secure dashboard to manage enquiries, customers, quotations, projects, procurement, payments and technical operations.

Build this as a serious commercial company platform, not merely a demonstration website.