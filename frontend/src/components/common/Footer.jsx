import React from 'react';
import { Shield, GitBranch, Cpu, Server } from 'lucide-react';

const footerLinks = [
  { label: "Marketplace", href: "/marketplace" },
  { label: "Playground", href: "/dev/playground" },
  { label: "Monetization", href: "/owner/dashboard" },
];

export const Footer = () => {
  return (
    <footer className="mt-auto border-t border-slate-800 bg-slate-950 text-slate-400">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-6 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
        <div className="flex items-center gap-2 text-sm font-semibold text-white">
          <Shield aria-hidden="true" className="h-5 w-5 text-indigo-400" />
          <span>APIShield</span>
        </div>

        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {footerLinks.map(({ label, href }) => (
              <li key={href}>
                <a
                  href={href}
                  className="rounded-sm transition-colors hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-indigo-400"
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </nav>

        <p className="text-xs">
          © {new Date().getFullYear()} APIShield. All rights reserved.
        </p>
      </div>
    </footer>
  );
};
