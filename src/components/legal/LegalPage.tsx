import { Link, useParams } from "react-router-dom";

/**
 * DRAFT legal pages. These are placeholders written by an engineer, NOT a
 * lawyer. Before selling anything they must be reviewed by counsel and have
 * the company/entity, jurisdiction and contact details filled in. The visible
 * banner keeps that honest for anyone who reads them in the meantime.
 */

const ENTITY = "[LEGAL ENTITY — fill in]";
const CONTACT = "[contact email — fill in]";
const JURISDICTION = "[jurisdiction — fill in]";

type Section = { h: string; p: string[] };
type Doc = { title: string; updated: string; intro: string; sections: Section[] };

const DOCS: Record<string, Doc> = {
  terms: {
    title: "Terms of Service",
    updated: "DRAFT",
    intro:
      `These terms govern use of the Ekza Spaces application and the sale of Space NFTs by ${ENTITY}. By connecting a wallet or minting a Space you agree to them.`,
    sections: [
      {
        h: "1. What a Space is",
        p: [
          "A Space is a non-fungible token (NFT) on the Solana blockchain representing a numbered 3D room. Holding the NFT lets you set the room's name, layout, editor allowlist and visibility.",
          "A Space is a digital collectible and a utility within the application. It is NOT an investment, a security, a share, or a promise of profit. Do not buy a Space expecting its value to rise.",
        ],
      },
      {
        h: "2. Minting and payment",
        p: [
          "Minting transfers SOL from your wallet to the project treasury plus Solana network rent and fees. The price and supply are set on-chain and visible before you confirm.",
          "All transactions are executed by the Solana network and are irreversible. We cannot reverse, refund or alter a completed mint. See the Refund Policy.",
        ],
      },
      {
        h: "3. Your content",
        p: [
          "You are responsible for everything you place in a Space, including links and referenced 3D models. You must have the rights to it and it must not be illegal, infringing, deceptive or harmful.",
          "We may remove content or restrict a Space that violates these terms or applicable law, without refund. Room layouts are stored on our servers; we may keep backups.",
        ],
      },
      {
        h: "4. Availability",
        p: [
          "The application and its realtime servers are provided \"as is\" and \"as available\". We do not guarantee uninterrupted service, and we may change, suspend or discontinue features.",
          "The on-chain NFT persists independently of our servers; the interactive room experience depends on services we operate and may change over time.",
        ],
      },
      {
        h: "5. Limitation of liability",
        p: [
          `To the maximum extent permitted by law, ${ENTITY} is not liable for indirect, incidental or consequential damages, or for losses arising from blockchain volatility, wallet compromise, network failure or third-party marketplaces.`,
        ],
      },
      {
        h: "6. Governing law",
        p: [`These terms are governed by the laws of ${JURISDICTION}. Contact: ${CONTACT}.`],
      },
    ],
  },
  privacy: {
    title: "Privacy Policy",
    updated: "DRAFT",
    intro:
      "This policy explains what the Ekza Spaces application collects. We aim to collect as little as possible.",
    sections: [
      {
        h: "1. Wallet data",
        p: [
          "When you connect a wallet we process your public address to read your NFTs and authenticate edits. A public address is pseudonymous and public on the blockchain by design.",
          "We ask you to sign a one-time message to prove wallet ownership for editing. Signing does not authorise any transaction or spend.",
        ],
      },
      {
        h: "2. Usage analytics",
        p: [
          "We collect coarse, privacy-preserving analytics (page views, approximate region from IP, hashed visitor id). We do not sell personal data.",
        ],
      },
      {
        h: "3. Room content",
        p: [
          "Layouts you save are stored on our servers alongside the Space id and the wallet that made the change, so the space can persist and sync between visitors.",
        ],
      },
      {
        h: "4. Your choices",
        p: [`You can stop using the app and disconnect your wallet at any time. For data requests contact ${CONTACT}.`],
      },
    ],
  },
  refunds: {
    title: "Refund Policy",
    updated: "DRAFT",
    intro: "Minting a Space is a blockchain transaction and is final.",
    sections: [
      {
        h: "1. All sales are final",
        p: [
          "Because a mint is executed and settled by the Solana network, it cannot be reversed. We do not offer refunds for completed mints.",
          "You can resell or transfer your Space NFT on any Solana marketplace at a price you choose; the project does not guarantee any resale value.",
        ],
      },
      {
        h: "2. Failed transactions",
        p: [
          "If a transaction fails on-chain, no Space is minted and the network returns your SOL minus any network fee already spent. This is handled by Solana, not by us.",
        ],
      },
      { h: "3. Questions", p: [`Contact ${CONTACT}.`] },
    ],
  },
};

const ORDER: Array<{ slug: keyof typeof DOCS; label: string }> = [
  { slug: "terms", label: "Terms" },
  { slug: "privacy", label: "Privacy" },
  { slug: "refunds", label: "Refunds" },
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
            ekza space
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
          DRAFT — not legal advice. This template must be reviewed by a lawyer
          and have the entity, jurisdiction and contact details completed before
          any sale.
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
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
