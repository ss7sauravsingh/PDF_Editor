import { createRoot } from 'react-dom/client'
import { ArrowRight, ArrowUpRight, Files, Infinity, Linkedin, Mail, ShieldCheck } from 'lucide-react'
import '@fontsource-variable/inter'
import { SiteFooter, SiteHeader } from '../site/Chrome'
import '../theme.css'
import '../site/styles.css'
import './styles.css'

const email = 'ss7sauravsingh@gmail.com'
const linkedin = 'https://www.linkedin.com/in/ss7sauravsingh/'

const benefits = [
  { icon: ShieldCheck, title: 'Your files stay on your device', copy: 'PDFs and images are processed in your browser, without uploading them to a server.' },
  { icon: Infinity, title: 'Free with no daily limits', copy: 'Use the available tools as often as you need. You can get started without creating an account.' },
  { icon: Files, title: 'Everyday PDF tools in one place', copy: 'Edit and sign PDFs, merge or split files, remove or reorder pages, and turn images into PDFs.' },
]

function About() {
  return (
    <>
      <SiteHeader page="about" />
      <main id="main" className="site-container about-page">
        <section className="about-intro" aria-labelledby="about-heading">
          <h1 id="about-heading">About PDF Ninjaa</h1>
          <p>PDF Ninjaa makes everyday PDF work easier. Open a file, make your changes, and download the result directly from your browser.</p>
          <a className="about-cta" href="../#pdf-tools">Browse PDF tools <ArrowRight size={16} aria-hidden="true" /></a>
        </section>

        <section className="about-benefits" aria-labelledby="why-heading">
          <h2 id="why-heading">Why use PDF Ninjaa?</h2>
          <ul>
            {benefits.map(({ icon: Icon, title, copy }) => (
              <li key={title}>
                <span className="benefit-icon"><Icon size={21} strokeWidth={1.8} aria-hidden="true" /></span>
                <h3>{title}</h3>
                <p>{copy}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="about-profile" id="about-saurav" aria-labelledby="profile-heading">
          <div className="profile-copy">
            <p className="profile-label">About me</p>
            <h2 id="profile-heading">Saurav Singh</h2>
            <p>I designed PDF Ninjaa to make everyday PDF work simpler. I wanted a place where anyone could edit, sign, and organize PDFs while keeping their files private.</p>
          </div>
          <address className="contact-links">
            <a href={linkedin}><Linkedin size={18} aria-hidden="true" /> LinkedIn <ArrowUpRight size={15} aria-hidden="true" /></a>
            <a href={`mailto:${email}`}><Mail size={18} aria-hidden="true" /> <span>{email}</span></a>
          </address>
        </section>
      </main>
      <SiteFooter page="about" />
    </>
  )
}

createRoot(document.getElementById('root')!).render(<About />)
