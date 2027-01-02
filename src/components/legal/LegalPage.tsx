import { AnalyticsChoice } from "../../analytics/first-party";
import { tr } from "../../i18n";
import { Link, useParams } from "react-router-dom";

/**
 * DRAFT legal pages. These are placeholders written by an engineer, NOT a
 * lawyer. Before selling anything they must be reviewed by counsel and have
 * the company/entity, jurisdiction and contact details filled in. The visible
 * banner keeps that honest for anyone who reads them in the meantime.
 */

const ENTITY = tr("[LEGAL ENTITY — fill in]");
const CONTACT = tr("[contact email — fill in]");
const JURISDICTION = tr("[jurisdiction — fill in]");

type Section = { h: string; p: string[] };
type Doc = { title: string; updated: string; intro: string; sections: Section[] };

const DOCS: Record<string, Doc> = {
  terms: {
    title: tr("Terms of Service"),
    updated: tr("DRAFT"),
    intro:
      tr("These terms govern use of the Ekza Spaces application and the sale of Space NFTs by {0}. By connecting a wallet or minting a Space you agree to them.", ENTITY),
    sections: [
      {
        h: tr("1. What a Space is"),
        p: [
          tr("A Space is a non-fungible token (NFT) on the Solana blockchain representing a numbered 3D room. Holding the NFT lets you set the room's name, layout, editor allowlist and visibility."),
          tr("A Space is a digital collectible and a utility within the application. It is NOT an investment, a security, a share, or a promise of profit. Do not buy a Space expecting its value to rise."),
        ],
      },
      {
        h: tr("2. Minting and payment"),
        p: [
          tr("Minting transfers SOL from your wallet to the project treasury plus Solana network rent and fees. The price and supply are set on-chain and visible before you confirm."),
          tr("All transactions are executed by the Solana network and are irreversible. We cannot reverse, refund or alter a completed mint. See the Refund Policy."),
        ],
      },
      {
        h: tr("3. Your content"),
        p: [
          tr("You are responsible for everything you place in a Space, including links and referenced 3D models. You must have the rights to it and it must not be illegal, infringing, deceptive or harmful."),
          tr("We may remove content or restrict a Space that violates these terms or applicable law, without refund. Room layouts are stored on our servers; we may keep backups."),
        ],
      },
      {
        h: tr("4. Availability"),
        p: [
          tr("The application and its realtime servers are provided \"as is\" and \"as available\". We do not guarantee uninterrupted service, and we may change, suspend or discontinue features."),
          tr("The on-chain NFT persists independently of our servers; the interactive room experience depends on services we operate and may change over time."),
        ],
      },
      {
        h: tr("5. Limitation of liability"),
        p: [
          tr("To the maximum extent permitted by law, {0} is not liable for indirect, incidental or consequential damages, or for losses arising from blockchain volatility, wallet compromise, network failure or third-party marketplaces.", ENTITY),
        ],
      },
      {
        h: tr("6. Governing law"),
        p: [tr("These terms are governed by the laws of {0}. Contact: {1}.", JURISDICTION, CONTACT)],
      },
    ],
  },
  privacy: {
    title: tr("Privacy Policy"),
    updated: tr("DRAFT"),
    intro:
      tr("This policy explains what the Ekza Spaces application collects. We aim to collect as little as possible."),
    sections: [
      {
        h: tr("1. Wallet data"),
        p: [
          tr("When you connect a wallet we process your public address to read your NFTs and authenticate edits. A public address is pseudonymous and public on the blockchain by design."),
          tr("We ask you to sign a one-time message to prove wallet ownership for editing. Signing does not authorise any transaction or spend."),
        ],
      },
      {
        h: tr("2. Usage analytics"),
        p: [
          tr("A temporary code links a landing visit to Space for up to 30 minutes. To estimate returns, this browser saves only the first and latest visit dates and sends a day category. Turning off analytics clears those dates. The landing page has its own setting."),
          tr("Online, we count world visits, transitions, active time, language and device category. A random session code is kept in memory, separate from your account. We store hourly totals for 30 days without names, IP addresses, wallet addresses, links or chat. Offline worlds send nothing."),
        ],
      },
      {
        h: tr("3. Room content"),
        p: [
          tr("Layouts you save are stored on our servers alongside the Space id and the wallet that made the change, so the space can persist and sync between visitors."),
        ],
      },
      {
        h: tr("4. Your choices"),
        p: [tr("You can stop using the app and disconnect your wallet at any time. For data requests contact {0}.", CONTACT)],
      },
    ],
  },
  refunds: {
    title: tr("Refund Policy"),
    updated: tr("DRAFT"),
    intro: tr("Minting a Space is a blockchain transaction and is final."),
    sections: [
      {
        h: tr("1. All sales are final"),
        p: [
          tr("Because a mint is executed and settled by the Solana network, it cannot be reversed. We do not offer refunds for completed mints."),
          tr("You can resell or transfer your Space NFT on any Solana marketplace at a price you choose; the project does not guarantee any resale value."),
        ],
      },
      {
        h: tr("2. Failed transactions"),
        p: [
          tr("If a transaction fails on-chain, no Space is minted and the network returns your SOL minus any network fee already spent. This is handled by Solana, not by us."),
        ],
      },
      { h: tr("3. Questions"), p: [tr("Contact {0}.", CONTACT)] },
    ],
  },
};

const ORDER: Array<{ slug: keyof typeof DOCS; label: string }> = [
  { slug: "terms", label: tr("Terms") },
  { slug: "privacy", label: tr("Privacy") },
  { slug: "refunds", label: tr("Refunds") },
];

export default function LegalPage() {
  const { doc } = useParams();
  const key = (doc && doc in DOCS ? doc : "terms") as keyof typeof DOCS;
  const active = DOCS[key];

  return (
    <main className="min-h-screen bg-[#05060a] text-white">
      <div className="mx-auto max-w-3xl px-5 py-10">
        <div className="mb-6 flex items-center justify-between">
          <Link to="/mint" className="font-audiowide text-lg tracking-wide">
            {tr("ekza space")}
          </Link>
          <nav className="flex gap-3 text-sm">
            {ORDER.map((item) => (
              <Link
                key={item.slug}
                to={`/legal/${item.slug}`}
                className={
                  item.slug === key
                    ? "text-cyan-200 underline underline-offset-4"
                    : "text-white/60 hover:text-white"
                }
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="mb-6 rounded-lg border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-xs leading-5 text-amber-100">
          {tr("DRAFT — not legal advice. This template must be reviewed by a lawyer and have the entity, jurisdiction and contact details completed before any sale.")}
        </div>

        <h1 className="text-2xl font-semibold">{active.title}</h1>
        <div className="mt-1 text-xs uppercase tracking-wide text-white/40">
          {active.updated}
        </div>
        <p className="mt-4 text-sm leading-7 text-white/75">{active.intro}</p>

        <div className="mt-8 space-y-6">
          {active.sections.map((section) => (
            <section key={section.h}>
              <h2 className="text-sm font-semibold text-white/90">{section.h}</h2>
              {section.p.map((para, index) => (
                <p key={index} className="mt-2 text-sm leading-7 text-white/70">
                  {para}
                </p>
              ))}
              {key === "privacy" && section === active.sections[1] && <AnalyticsChoice />}
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
