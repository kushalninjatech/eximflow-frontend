"use client";

import { Button, ButtonLink, IconButton, Kbd, ShortcutHint, SplitButton } from "@/components/ui";
import { IconArrowRight, IconCopy, IconDownload, IconEdit, IconMore, IconPlus, IconTrash } from "@/components/ui/icons";
import { useUiT } from "@/components/ui/i18n";
import { useToast } from "@/components/ui/toast";
import { Row, Section, Specimen } from "./frame";

export function ActionsSection() {
  const t = useUiT();
  const toast = useToast();
  return (
    <Section id="actions" title={t("catalogue.groups.actions")} description={t("catalogue.desc.actions")}>
      <Specimen title="Button" note="primary · secondary · ghost · action · danger · AI" wide>
        <Row label={t("catalogue.states.variants")}>
          <Button variant="primary">Create quotation QT-26-118</Button>
          <Button variant="secondary">Save draft</Button>
          <Button variant="ghost">Cancel</Button>
          <Button variant="action" icon={<IconPlus size={14} />}>
            New shipment
          </Button>
          <Button variant="danger" icon={<IconTrash size={13} />}>
            Archive
          </Button>
          <Button variant="dangerSolid">Delete permanently</Button>
          <Button variant="ai">Draft with AI</Button>
          <Button variant="dashed" icon={<IconPlus size={13} />}>
            Add line
          </Button>
          <Button variant="link">View history</Button>
        </Row>
        <Row label={t("catalogue.states.sizes")}>
          <Button size="sm">Small</Button>
          <Button size="md">Medium</Button>
          <Button size="lg" variant="primary" iconEnd={<IconArrowRight size={14} className="rtl:-scale-x-100" />}>
            Approve & send
          </Button>
        </Row>
        <Row label={t("catalogue.states.states")}>
          <Button variant="primary" loading>
            Finalize invoice
          </Button>
          <Button variant="secondary" disabled>
            Disabled
          </Button>
          <Button variant="ai" loading>
            Drafting…
          </Button>
        </Row>
      </Specimen>
      <Specimen title="IconButton" note={t("catalogue.notes.iconButton")}>
        <Row>
          <IconButton label="Edit" icon={<IconEdit size={15} />} shortcut="e" />
          <IconButton label="Copy reference" icon={<IconCopy size={15} />} variant="secondary" />
          <IconButton label="Download PDF" icon={<IconDownload size={15} />} />
          <IconButton label="More actions" icon={<IconMore size={16} />} />
          <IconButton label="Archive" icon={<IconTrash size={15} />} variant="danger" />
          <IconButton label="Saving" icon={<IconEdit size={15} />} loading />
          <IconButton label="Disabled" icon={<IconEdit size={15} />} disabled />
        </Row>
      </Specimen>
      <Specimen title="SplitButton" note={t("catalogue.notes.split")}>
        <Row>
          <SplitButton
            onClick={() => toast("Saved quotation QT-26-118")}
            items={[
              { key: "new", label: "Save and create another", onSelect: () => toast("Saved; new quotation started") },
              { key: "draft", label: "Save as draft", onSelect: () => toast("Saved as draft") },
              { key: "sep", kind: "separator" },
              { key: "pdf", label: "Save and download PDF", icon: <IconDownload size={13} />, onSelect: () => toast("PDF ready") },
            ]}
          >
            Save quotation
          </SplitButton>
          <SplitButton variant="secondary" size="sm" items={[{ key: "csv", label: "CSV" }, { key: "xlsx", label: "Excel" }]}>
            Export
          </SplitButton>
        </Row>
      </Specimen>
      <Specimen title="ButtonLink" note={t("catalogue.notes.buttonLink")}>
        <Row>
          <ButtonLink href="#actions" variant="secondary">
            Open shipment EXP-0418
          </ButtonLink>
          <ButtonLink href="#actions" variant="primary">
            Go to approvals
          </ButtonLink>
          <ButtonLink href="#actions" variant="link">
            All documents
          </ButtonLink>
        </Row>
      </Specimen>
      <Specimen title="Kbd · ShortcutHint" note={t("catalogue.notes.kbd")}>
        <Row>
          <Kbd keys="mod+k" />
          <Kbd keys="mod+enter" />
          <Kbd keys="shift+?" />
          <Kbd keys="g s" />
          <Kbd>J</Kbd>
          <Kbd>K</Kbd>
        </Row>
        <Row>
          <ShortcutHint label="Search" keys="mod+k" />
          <ShortcutHint label="Save" keys="mod+enter" />
          <ShortcutHint label="Go to shipments" keys="g s" />
        </Row>
      </Specimen>
    </Section>
  );
}
