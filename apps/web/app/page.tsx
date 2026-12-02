import { redirect } from 'next/navigation';

// SAXI-OS is the company's internal tool. Clients reach SaxsProjects through the website (saxsprojects.co.za),
// whose enquiries go to the Team Hub, so there is no public page here.
export default function Home() {
  redirect('/admin');
}
