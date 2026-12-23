const fs = require('fs');
const path = require('path');

const signupPath = path.resolve(__dirname, '../../frontend/html/auth/signup.html');
const signupHtml = fs.readFileSync(signupPath, 'utf8');

console.log('=== SIGNUP HTML TERMS VALIDATION ===');

const hasLink = signupHtml.includes('openTermsModal(event)');
console.log('1. Terms link with openTermsModal(event):', hasLink ? 'PASS' : 'FAIL');

const hasOverlay = signupHtml.includes('id="terms-modal-overlay"');
console.log('2. Terms modal overlay (#terms-modal-overlay):', hasOverlay ? 'PASS' : 'FAIL');

const hasHeader = signupHtml.includes('TERMS AND CONDITIONS') && signupHtml.includes('TechMinds Rental Management Platform');
console.log('3. Terms Header & TechMinds platform title:', hasHeader ? 'PASS' : 'FAIL');

const hasDate = signupHtml.includes('Effective Date: 22 October 2026') && signupHtml.includes('Last Updated: 22 October 2026');
console.log('4. Effective & Last Updated Dates (22 October 2026):', hasDate ? 'PASS' : 'FAIL');

const hasLegalNote = signupHtml.includes('Important legal note: This document is a draft for review');
console.log('5. Important legal note callout:', hasLegalNote ? 'PASS' : 'FAIL');

const sections = [
  '1. Definitions',
  '2. Eligibility and Account Responsibilities',
  '3. Rental Catalogue and Availability',
  '4. Booking, Quotations and Rental Agreement',
  '5. Pricing, Payments and Invoicing',
  '6. Security Deposit',
  '7. Pickup, Handover and Delivery',
  '8. Customer Obligations During the Rental Period',
  '9. Rental Extensions and Late Returns',
  '10. Returns, Inspection and Damage Assessment',
  '11. Cancellation, Rescheduling and Operator-Initiated Cancellation',
  '12. AI-Assisted Recommendations',
  '13. Personal Data and Privacy',
  '14. Customer Support and Grievance Redressal',
  '15. Platform Availability, Security and Acceptable Use',
  '16. Liability and Consumer Rights',
  '17. Suspension and Termination',
  '18. Changes to These Terms',
  '19. Governing Law and Disputes',
  '20. General Provisions',
  '21. Contact and Legal Notices'
];

let allSectionsFound = true;
sections.forEach(sec => {

  const titlePart = sec.split('. ')[1];
  const found = signupHtml.includes(titlePart);
  if (!found) {
    console.error(`Missing section: ${sec}`);
    allSectionsFound = false;
  }
});
console.log('6. All 21 sections present in modal:', allSectionsFound ? 'PASS' : 'FAIL');

const hasAcceptBtn = signupHtml.includes('acceptAndCloseTermsModal()');
const hasCloseBtn = signupHtml.includes('closeTermsModal()');
console.log('7. Modal action buttons (Close & Accept):', (hasAcceptBtn && hasCloseBtn) ? 'PASS' : 'FAIL');

const termsPath = path.resolve(__dirname, '../../frontend/html/booking/terms.html');
const termsExists = fs.existsSync(termsPath);
console.log('8. Standalone terms.html created:', termsExists ? 'PASS' : 'FAIL');

if (hasLink && hasOverlay && hasHeader && hasDate && hasLegalNote && allSectionsFound && hasAcceptBtn && termsExists) {
  console.log('\n🎉 ALL TERMS AND CONDITIONS CHECKS PASSED PERFECTLY!');
  process.exit(0);
} else {
  console.error('\n❌ Some checks failed.');
  process.exit(1);
}
