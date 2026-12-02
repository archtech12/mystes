# IMPORTANT PROJECT DIRECTION: STES LICENSING PORTAL WILL BE PART OF THE NURIX SOLUTIONS COMPANY WEBSITE

I want to clarify an important business and deployment requirement.

The **Nurix Solutions Licensing & Activation Portal must be integrated into my official Nurix Solutions company website.**

It is NOT intended to be an unrelated standalone website or an independent public platform with a separate brand.

The licensing portal is one of the services provided through my company's website.

## 1. Company Website Integration

The company website will serve as the main online presence of Nurix Solutions.

It should include the following sections:

- Home
- About Us
- Our Services
- Products
- STES Product Page
- Contact
- Customer Licensing Portal

The licensing portal should be accessible directly from the company website through a clearly visible **Customer Portal / Licensing** link.

## 2. Licensing Portal Structure

The portal should provide two distinct interfaces:

**Customer Portal**
- Customer registration and login.
- Business information.
- STES subscription details.
- Device activation and management.
- Licence status.
- Subscription renewal.
- Payment history.
- Offline activation request and licence downloads.
- Customer support.

**Administration Portal**
- Secure administrator login.
- Customer and business management.
- Subscription management.
- Licence issuance.
- Device seat management.
- Licence suspension and revocation.
- Payment verification.
- Audit logs.
- Product and subscription plan management.

Administrative functions must never be exposed to ordinary customers.

## 3. Technical Architecture

The company website, customer portal and licensing backend should work as one integrated business platform while maintaining proper technical and security separation.

The architecture should support:

- Public company website.
- Customer-facing licensing portal.
- Restricted administration interface.
- Central licensing API.
- Central licensing database.
- Protected Ed25519 signing service.

The STES desktop application will communicate with the licensing API for online activation and entitlement renewal. Offline activation must continue to work through the existing signed request and response mechanism.

The private signing key must never be exposed in frontend code or publicly accessible website files.

## 4. Important Development Instructions

Before making changes:

1. Inspect the existing licensing portal.
2. Inspect the existing company website project if available.
3. Determine how the portal should integrate with the website.
4. Identify whether a dedicated subdomain or a website route is more appropriate.
5. Identify any architectural changes required for secure production deployment.

Do not assume that my company website already exists in the repository.

Do not create a separate unrelated website for the licensing portal.

Do not duplicate the existing licensing functionality or create unnecessary databases.

Preserve the existing STES activation and offline licensing functionality.

Do not start implementation until the integration architecture and deployment plan have been documented and reviewed.

## 5. Expected Outcome

The final result should be a professional Nurix Solutions digital platform where customers can discover our company, learn about STES, purchase or manage subscriptions, activate their devices and receive support through the same company website.

**The licensing portal belongs to Nurix Solutions. It is part of our company's website and business infrastructure, not a separate product or independent brand.**