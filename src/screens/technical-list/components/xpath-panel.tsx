import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  Copy01Icon,
  RefreshIcon,
  SourceCodeIcon,
  ViewIcon,
} from "@hugeicons/core-free-icons";
import { createMemo, createSignal, For, Index, Match, Show, Switch, type JSX } from "solid-js";

import { Button } from "@/components/ui/button";
import { ChipButton } from "@/components/ui/chip";
import { cx } from "@/components/ui/cx";
import { HugeiconsIcon } from "@/components/ui/hugeicons-icon";
import { Note, SkeletonRows, StateMessage, StatusDot } from "@/components/ui/status";
import { Textarea } from "@/components/ui/textarea";
import { copyWithFeedback } from "@/utils/clipboard";
import { errorMessage } from "@/utils/error-message";
import { t } from "@/utils/i18n-page";

import { useSidebar } from "../sidebar-store";
import { closedTabOf, type PageMatch } from "../xpath/arch-page-map";
import type { LoadedArch } from "../xpath/arch-source";
import {
  attributeLabel,
  branchFrom,
  locationLabel,
  openingTag,
  shortTag,
} from "../xpath/element-tag";
import { moduleOf } from "../xpath/inherit-snippet";
import type { XmlError } from "../xpath/parser-error";
import { replaceSpecExpression } from "../xpath/spec-rewrite";
import { generateXPath } from "../xpath/xpath-generator";
import { isTemplate, type SpecResult } from "../xpath/xpath-tool";
import type { TracedPart, XPathTrace } from "../xpath/xpath-trace";
import { ArchTrail } from "./arch-trail";
import { ArchViewerModal } from "./arch-viewer-modal";
import { CopyAsMenu } from "./copy-as-menu";
import { TechnicalBadge } from "./technical-card";

const iconProps = { strokeWidth: 1.6 } as const;
const MAX_OTHER_MATCHES = 9;
const MAX_FOUND_BEFORE = 5;
const MAX_TAB_NAME_LENGTH = 24;

const Chevron = (props: { expanded: boolean }) => (
  <HugeiconsIcon
    icon={ArrowRight01Icon}
    size={13}
    {...iconProps}
    class={cx(
      "shrink-0 text-ink-3 transition-transform duration-200 ease-theme rtl:-scale-x-100",
      props.expanded ? "rotate-90 rtl:-rotate-90" : undefined,
    )}
  />
);

const isElement = (node: Node): node is Element => node.nodeType === Node.ELEMENT_NODE;

const VIEW_NAME_CLASS = "m-0 min-w-0 truncate font-mono text-ui font-normal text-ink";

const TemplateTitle = () => {
  const sidebar = useSidebar();
  const key = () => sidebar.xpath.current()?.model;
  const keys = () => sidebar.xpath.templates.keys();
  return (
    <Show
      when={keys().length > 1}
      fallback={
        <h3 class={VIEW_NAME_CLASS} title={key()}>
          {key()}
        </h3>
      }
    >
      <div class="relative flex max-w-full min-w-0 items-center rounded-tight hover:bg-surface-3">
        <select
          class="-my-0.5 field-sizing-content max-w-full min-w-0 cursor-pointer appearance-none truncate border-0 bg-transparent py-0.5 pe-5 font-mono text-ui text-ink"
          aria-label={t("technical_list.xpath.template_label")}
          title={key()}
          value={key()}
          onChange={(event) => sidebar.xpath.selectTemplate(event.currentTarget.value)}
        >
          <For each={keys()}>
            {(option) => (
              <option value={option} selected={option === key()}>
                {option}
              </option>
            )}
          </For>
        </select>
        <HugeiconsIcon
          icon={ArrowDown01Icon}
          size={13}
          {...iconProps}
          class="pointer-events-none absolute inset-e-1 text-ink-3"
        />
      </div>
    </Show>
  );
};

const PickCandidates = () => {
  const sidebar = useSidebar();
  const others = () => {
    const target = sidebar.xpath.results()[0]?.trace.matches[0];
    return sidebar.xpath.pickCandidates().filter(({ element }) => element !== target);
  };
  return (
    <Show when={others().length > 0}>
      <Note tone="warning">
        {t("technical_list.xpath.pick_ambiguous")}
        <span class="mt-1 flex flex-wrap gap-1">
          <For each={others()}>
            {(candidate) => {
              const label = `${candidate.view.model}: ${shortTag(candidate.element)}`;
              return (
                <ChipButton
                  label={label}
                  title={label}
                  onClick={() => sidebar.xpath.targetCandidate(candidate)}
                >
                  {shortTag(candidate.element)}
                </ChipButton>
              );
            }}
          </For>
        </span>
      </Note>
    </Show>
  );
};

const ViewHeader = (props: { loaded: LoadedArch; onShowArch: () => void }) => {
  const sidebar = useSidebar();
  const view = () => props.loaded.view;
  const current = () => sidebar.xpath.current();

  return (
    <div>
      <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Show
          when={isTemplate(current())}
          fallback={
            <div class="flex max-w-full min-w-0 items-center gap-2">
              <h3 class={VIEW_NAME_CLASS} title={view()?.name}>
                {view()?.xml_id || view()?.name || current()?.model}
              </h3>
              <span class="shrink-0 text-ui text-ink-3">{current()?.viewType}</span>
            </div>
          }
        >
          <TemplateTitle />
        </Show>
        <div class="ms-auto flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="xs"
            class="gap-1 text-xs"
            title={t("technical_list.xpath.show_arch")}
            onClick={props.onShowArch}
          >
            <HugeiconsIcon icon={SourceCodeIcon} size={13} {...iconProps} />
            {t("technical_list.xpath.arch_action")}
          </Button>
          <Button
            variant="ghost"
            size="xs"
            class="gap-1 text-xs"
            title={t("technical_list.xpath.reload")}
            onClick={() => sidebar.xpath.reload()}
          >
            <HugeiconsIcon icon={RefreshIcon} size={13} {...iconProps} />
            {t("technical_list.xpath.reload_action")}
          </Button>
        </div>
      </div>
      <Show when={sidebar.xpath.isOtherView() && !isTemplate(current())}>
        <div class="flex items-center gap-2 text-ui text-ink-3">
          <span class="min-w-0 truncate font-mono">{current()?.model}</span>
          <Button
            variant="link"
            size="xs"
            class="h-auto shrink-0 px-0 text-xs"
            onClick={() => sidebar.xpath.backToMainView()}
          >
            {t("technical_list.xpath.back_to_main")}
          </Button>
        </div>
      </Show>
    </div>
  );
};

const isBareExpression = (input: string) => !input.trim().startsWith("<");

const XPathInput = (props: { loaded: LoadedArch }) => {
  const sidebar = useSidebar();
  const canCopyAs = () =>
    isBareExpression(sidebar.xpath.input()) &&
    sidebar.xpath.results().some((result) => result.trace.matches.some(isElement));

  return (
    <div class="mt-2 flex flex-col gap-1.5">
      <div class="rounded-tight border border-solid border-line-strong bg-surface focus-within:border-accent">
        <Textarea
          size="sm"
          rows={2}
          fullWidth
          spellcheck={false}
          class="field-sizing-content max-h-48 min-h-12 resize-none border-0 bg-transparent font-mono text-xs shadow-none outline-none"
          placeholder={t("technical_list.xpath.placeholder")}
          aria-label={t("technical_list.xpath.input_label")}
          value={sidebar.xpath.input()}
          onInput={(event) => sidebar.xpath.setInput(event.currentTarget.value)}
        />
        <Show when={sidebar.xpath.input()}>
          <div class="relative flex items-center gap-1 border-t border-solid border-line-soft p-1">
            <Button
              variant="ghost"
              size="xs"
              class="gap-1 text-xs"
              aria-label={t("technical_list.xpath.copy_expression")}
              onClick={(event) =>
                copyWithFeedback(sidebar.xpath.input().trim(), event.currentTarget)
              }
            >
              <HugeiconsIcon icon={Copy01Icon} size={12} {...iconProps} />
              {t("technical_list.xpath.copy")}
            </Button>
            <Show when={canCopyAs()}>
              <CopyAsMenu expr={sidebar.xpath.input().trim()} loaded={props.loaded} />
            </Show>
            <Button
              variant="ghost"
              size="xs"
              class="ms-auto text-xs text-ink-3"
              onClick={() => sidebar.xpath.setInput("")}
            >
              {t("technical_list.xpath.clear")}
            </Button>
          </div>
        </Show>
      </div>
      <Show when={sidebar.xpath.pickError()}>
        <Note tone="warning">{t("technical_list.xpath.pick_not_in_arch")}</Note>
      </Show>
      <PickCandidates />
      <OtherTemplates />
    </div>
  );
};

const partTone = (trace: XPathTrace, index: number) => {
  if (trace.failingIndex === -1 || index < trace.failingIndex) return "ok";
  return index === trace.failingIndex ? "failing" : "skipped";
};

const partCount = (part: TracedPart, tone: ReturnType<typeof partTone>) => {
  if (tone === "skipped") return "–";
  return part.error ? "!" : part.count;
};

const StepTable = (props: { parts: TracedPart[]; trace: XPathTrace }) => (
  <table
    class="w-full table-fixed border-collapse text-ui"
    aria-label={t("technical_list.xpath.steps")}
  >
    <thead class="text-ink-3">
      <tr>
        <th scope="col" class="p-0 pb-1 text-start font-normal">
          {t("technical_list.xpath.steps_part")}
        </th>
        <th scope="col" class="w-2/5 p-0 pb-1 text-end font-normal">
          {t("technical_list.xpath.steps_found")}
        </th>
      </tr>
    </thead>
    <tbody>
      <Index each={props.parts}>
        {(part, index) => {
          const tone = () => partTone(props.trace, index);
          return (
            <tr
              class={cx(
                "border-t border-solid border-line-soft",
                { ok: "text-ink-2", failing: "text-error-ink", skipped: "text-ink-4" }[tone()],
              )}
            >
              <td class="truncate p-0 py-1 font-mono" title={part().text}>
                {part().text}
              </td>
              <td class="p-0 py-1 text-end tabular-nums">{partCount(part(), tone())}</td>
            </tr>
          );
        }}
      </Index>
    </tbody>
  </table>
);

const FoundBefore = (props: { nodes: Node[] }) => {
  const elements = () => props.nodes.filter(isElement);
  return (
    <Show when={elements().length > 0}>
      <div class="border-t border-solid border-line-soft pt-2">
        <p class="m-0 mb-1 text-ui text-ink-3">
          {t("technical_list.xpath.found_before", [elements().length])}
        </p>
        <ul class="m-0 flex list-none flex-col gap-0.5 p-0 font-mono text-ui text-ink-2">
          <For each={elements().slice(0, MAX_FOUND_BEFORE)}>
            {(element) => (
              <li class="truncate" title={openingTag(element)}>
                {shortTag(element)}
              </li>
            )}
          </For>
          <Show when={elements().length > MAX_FOUND_BEFORE}>
            <li class="text-ink-3">+ {elements().length - MAX_FOUND_BEFORE}</li>
          </Show>
        </ul>
      </div>
    </Show>
  );
};

const Suggestions = (props: { result: SpecResult; onApply: (expr: string) => void }) => (
  <Show when={props.result.trace.suggestions.length > 0}>
    <div class="flex flex-wrap items-center gap-1">
      <span class="text-ui text-ink-3">{t("technical_list.xpath.did_you_mean")}</span>
      <For each={props.result.trace.suggestions}>
        {(suggestion) => (
          <ChipButton
            label={suggestion.label}
            title={suggestion.expr}
            onClick={() => props.onApply(suggestion.expr)}
          >
            {suggestion.label}
          </ChipButton>
        )}
      </For>
    </div>
  </Show>
);

const isDisplayed = (match: PageMatch) => match.kind === "exact" || match.kind === "inside";

const MatchBadge = (props: { element: Element }) => {
  const sidebar = useSidebar();
  const badge = (): { label: string; hint: string; tone: "neutral" | "warning" } | null => {
    const match = sidebar.pageMatch(props.element);
    if (match.kind === "inside") {
      return {
        label: t("technical_list.xpath.on_page_inside"),
        hint: t("technical_list.xpath.on_page_inside_hint"),
        tone: "neutral",
      };
    }
    if (isDisplayed(match) || closedTabOf(match)) return null;
    return {
      label: t("technical_list.field_item.hidden_now"),
      hint: t("technical_list.field_item.hidden_now_hint"),
      tone: "warning",
    };
  };
  return (
    <Show when={badge()}>
      {(value) => (
        <span class="ms-auto inline-flex shrink-0">
          <TechnicalBadge title={value().hint} tone={value().tone}>
            {value().label}
          </TechnicalBadge>
        </span>
      )}
    </Show>
  );
};

const shortTabName = (name: string) =>
  name.length > MAX_TAB_NAME_LENGTH ? `${name.slice(0, MAX_TAB_NAME_LENGTH).trimEnd()}…` : name;

const OpenTabButton = (props: { element: Element }) => {
  const sidebar = useSidebar();
  const closedTab = () => closedTabOf(sidebar.pageMatch(props.element));
  return (
    <Show when={closedTab()}>
      {(tab) => {
        const name = () => tab().textContent?.trim() ?? "";
        const highlightTab = () => sidebar.highlightElements([tab()]);
        return (
          <Button
            variant="ghost"
            size="xs"
            class="border-line text-xs"
            title={t("technical_list.xpath.open_tab_hint", [name()])}
            onMouseEnter={highlightTab}
            onMouseLeave={sidebar.clearHighlight}
            onFocus={highlightTab}
            onBlur={sidebar.clearHighlight}
            onClick={() => sidebar.reveal(props.element)}
          >
            {t("technical_list.xpath.open_tab", [shortTabName(name())])}
          </Button>
        );
      }}
    </Show>
  );
};

interface MatchProps {
  element: Element;
  loaded: LoadedArch;
  onShowInArch: (element: Element) => void;
}

const MatchView = (
  props: MatchProps & {
    class: string;
    label: (viewName: string) => string;
    children?: JSX.Element;
  },
) => {
  const owner = () => props.loaded.ownerOf(props.element);

  return (
    <div class="flex items-center gap-1">
      <Show when={owner()}>
        {(view) => (
          <span
            class={cx("min-w-0 truncate text-ui", props.class)}
            title={[view().xml_id, view().name].filter(Boolean).join(" · ")}
          >
            {props.label(view().xml_id || view().name)}
          </span>
        )}
      </Show>
      <div class="ms-auto flex shrink-0 items-center">
        {props.children}
        <Button
          variant="ghost"
          size="xs"
          class="gap-1 text-xs"
          onClick={() => props.onShowInArch(props.element)}
        >
          <HugeiconsIcon icon={ViewIcon} size={13} {...iconProps} />
          {t("technical_list.xpath.show_in_arch")}
        </Button>
      </div>
    </div>
  );
};

const Disclosure = (props: { label: string; children: JSX.Element }) => {
  const [expanded, setExpanded] = createSignal(false);
  return (
    <div class="flex flex-col gap-1">
      <button
        type="button"
        aria-expanded={expanded()}
        class="flex w-full cursor-pointer items-center gap-1.5 bg-transparent text-start text-ui text-ink-3 hover:text-ink"
        onClick={() => setExpanded(!expanded())}
      >
        <Chevron expanded={expanded()} />
        {props.label}
      </button>
      <Show when={expanded()}>
        <div class="ps-5">{props.children}</div>
      </Show>
    </div>
  );
};

const OtherTemplates = () => {
  const sidebar = useSidebar();
  const others = () => sidebar.xpath.otherTemplates();
  return (
    <Show when={others().length > 0}>
      <Disclosure label={t("technical_list.xpath.other_templates", [others().length])}>
        <ul class="m-0 flex max-h-40 list-none flex-col items-start gap-1 overflow-y-auto p-0">
          <For each={others()}>
            {({ key }) => (
              <li class="max-w-full">
                <ChipButton
                  label={key}
                  title={key}
                  onClick={() => sidebar.xpath.selectTemplate(key)}
                >
                  {key}
                </ChipButton>
              </li>
            )}
          </For>
        </ul>
      </Disclosure>
    </Show>
  );
};

const OtherMatch = (props: MatchProps & { target: Element }) => {
  const sidebar = useSidebar();
  const location = () => branchFrom(props.target, props.element).map(locationLabel);
  const isHidden = () => !isDisplayed(sidebar.pageMatch(props.element));
  return (
    <li
      class="border-t border-solid border-line-soft py-2 first:border-t-0"
      onMouseEnter={() => sidebar.highlightElements(sidebar.pageMatch(props.element).elements)}
      onMouseLeave={sidebar.clearHighlight}
    >
      <div class="flex items-center gap-2">
        <span
          class="flex min-w-0 font-mono text-ui text-ink-3"
          title={[...location(), openingTag(props.element)].join(" › ")}
        >
          <Show when={location().length > 0}>
            {/* Right to left, the ellipsis hides the far parents: the near ones tell matches apart. */}
            <span class="truncate" dir="rtl">
              <bdi dir="ltr">{location().join(" › ")}</bdi>
            </span>
            <span class="shrink-0 whitespace-pre"> › </span>
          </Show>
          <span class="max-w-full shrink-0 truncate font-semibold text-ink">
            {props.element.tagName} {attributeLabel(props.element)?.value}
          </span>
        </span>
        <Show when={isHidden()}>
          <MatchBadge element={props.element} />
        </Show>
      </div>
      <MatchView {...props} class="text-ink-3" label={(viewName) => viewName}>
        <OpenTabButton element={props.element} />
      </MatchView>
    </li>
  );
};

const OtherMatches = (
  props: Omit<MatchProps, "element"> & { target: Element; elements: Element[] },
) => (
  <Disclosure label={t("technical_list.xpath.other_matches", [props.elements.length])}>
    <ol class="m-0 list-none p-0">
      <For each={props.elements.slice(0, MAX_OTHER_MATCHES)}>
        {(element) => (
          <OtherMatch
            element={element}
            target={props.target}
            loaded={props.loaded}
            onShowInArch={props.onShowInArch}
          />
        )}
      </For>
      <Show when={props.elements.length > MAX_OTHER_MATCHES}>
        <li class="border-t border-solid border-line-soft py-2 text-ui text-ink-3">
          + {props.elements.length - MAX_OTHER_MATCHES}
        </li>
      </Show>
    </ol>
  </Disclosure>
);

const DependencyHint = (props: { element: Element; loaded: LoadedArch }) => {
  const sidebar = useSidebar();
  const module = () => moduleOf(props.loaded.ownerOf(props.element)?.xml_id ?? false);
  const viewModule = () => moduleOf(sidebar.xpath.inheritRefOfCurrent());
  return (
    <Show when={module() && module() !== viewModule() && module()}>
      {(name) => (
        <p class="m-0 text-ui text-ink-3">{t("technical_list.xpath.depends_hint", [name()])}</p>
      )}
    </Show>
  );
};

const SpecResultSection = (props: {
  result: SpecResult;
  loaded: LoadedArch;
  collapsible: boolean;
  expandedByDefault: boolean;
  onShowInArch: (element: Element) => void;
}) => {
  const sidebar = useSidebar();
  const trace = () => props.result.trace;
  const elements = createMemo(() => trace().matches.filter(isElement));
  const failed = () => trace().failingIndex >= 0;
  const collapsibleParts = () => {
    const parts = trace().parts;
    return !failed() && parts && parts.length > 1 ? parts : null;
  };
  const status = () => {
    if (trace().error) return { tone: "error", label: t("technical_list.xpath.invalid") } as const;
    if (elements().length === 0) {
      return { tone: "error", label: t("technical_list.xpath.not_found") } as const;
    }
    return {
      tone: "success",
      label: t("technical_list.xpath.match_count", [elements().length]),
    } as const;
  };

  const trailEnd = () => {
    const end = sidebar.xpath.trailEnd();
    return end && elements()[0].contains(end) ? end : elements()[0];
  };
  const withExpression = (expr: string) =>
    replaceSpecExpression(sidebar.xpath.input(), props.result.spec, expr);
  const targetElement = (element: Element) =>
    sidebar.xpath.targetFromTrail(withExpression(generateXPath(element).expr), trailEnd());

  const matchOffPage = () => {
    const element = trace().error ? undefined : elements()[0];
    return element && sidebar.pageMatch(element).kind !== "exact" ? element : null;
  };

  const [toggled, setToggled] = createSignal<boolean | null>(null);
  const isExpanded = () =>
    !props.collapsible || (toggled() ?? (props.expandedByDefault || status().tone === "error"));
  const applySuggestion = (expr: string) => {
    setToggled(true);
    sidebar.xpath.setInput(withExpression(expr));
  };
  const StatusLabel = () => (
    <StatusDot size="small" class="shrink-0 whitespace-nowrap" tone={status().tone}>
      {status().label}
    </StatusDot>
  );
  const PageMatchInfo = () => (
    <Show when={matchOffPage()}>
      {(element) => (
        <div class="ms-auto flex shrink-0 items-center gap-1">
          <OpenTabButton element={element()} />
          <MatchBadge element={element()} />
        </div>
      )}
    </Show>
  );

  return (
    <section class="border-b border-solid border-line">
      <Show when={props.collapsible}>
        <button
          type="button"
          aria-expanded={isExpanded()}
          title={props.result.spec.source}
          class="flex w-full cursor-pointer items-start gap-1.5 bg-surface-2 px-4 py-2 text-start hover:bg-surface-3"
          onClick={() => setToggled(!isExpanded())}
        >
          <span class="mt-1 inline-flex">
            <Chevron expanded={isExpanded()} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate font-mono text-ui text-ink">
              {props.result.spec.expr || props.result.spec.source}
            </span>
            <span class="block text-ui text-ink-3">
              {t("technical_list.xpath.position")}: {props.result.spec.position ?? "inside"}
            </span>
          </span>
          <StatusLabel />
        </button>
      </Show>
      <Show when={isExpanded()}>
        <div
          class={cx(
            "flex flex-col gap-2 px-4 py-3",
            props.collapsible ? "border-t border-solid border-line-soft" : undefined,
          )}
        >
          <Show when={!props.collapsible}>
            <div class="flex items-center gap-2">
              <StatusLabel />
              <PageMatchInfo />
            </div>
          </Show>
          <Show when={failed() && trace().parts}>
            {(parts) => <StepTable parts={parts()} trace={trace()} />}
          </Show>
          <Switch>
            <Match when={trace().error}>{(error) => <Note tone="error">{error()}</Note>}</Match>
            <Match when={elements().length === 0}>
              <Suggestions result={props.result} onApply={applySuggestion} />
              <FoundBefore nodes={trace().foundBeforeFailure} />
            </Match>
            <Match when={true}>
              <Show when={trace().matches.length > elements().length}>
                <Note tone="warning">{t("technical_list.xpath.not_elements")}</Note>
              </Show>
              <ArchTrail
                end={trailEnd()}
                match={elements()[0]}
                disabled={props.result.spec.kind === "node"}
                onSelect={targetElement}
                corner={props.collapsible ? <PageMatchInfo /> : undefined}
              />
              <MatchView
                element={elements()[0]}
                loaded={props.loaded}
                onShowInArch={props.onShowInArch}
                class="text-ink-2"
                label={(viewName) => t("technical_list.xpath.added_by", [viewName])}
              />
              <DependencyHint element={elements()[0]} loaded={props.loaded} />
              <Show when={elements().length > 1}>
                <OtherMatches
                  target={elements()[0]}
                  elements={elements().slice(1)}
                  loaded={props.loaded}
                  onShowInArch={props.onShowInArch}
                />
              </Show>
            </Match>
          </Switch>
          <Show when={collapsibleParts()}>
            {(parts) => (
              <Disclosure label={t("technical_list.xpath.steps")}>
                <StepTable parts={parts()} trace={trace()} />
              </Disclosure>
            )}
          </Show>
        </div>
      </Show>
    </section>
  );
};

const xmlErrorReason = (error: XmlError) => {
  if (error.kind === "unclosed") return t("technical_list.xpath.xml_unclosed", [error.tag]);
  if (error.kind === "unopened") return t("technical_list.xpath.xml_unopened", [error.tag]);
  return error.reason;
};

const xmlErrorMessage = (error: XmlError) => {
  const title =
    error.line === null
      ? t("technical_list.xpath.invalid_xml")
      : t("technical_list.xpath.invalid_xml_line", [error.line]);
  return [title, xmlErrorReason(error)].filter(Boolean).join(": ");
};

const XPathResults = (props: { loaded: LoadedArch; onShowInArch: (element: Element) => void }) => {
  const sidebar = useSidebar();
  const parsed = () => sidebar.xpath.parsed();
  const specs = () => {
    const value = parsed();
    return "specs" in value ? value : null;
  };
  const xmlError = () => {
    const value = parsed();
    return "error" in value ? value.error : null;
  };
  const inheritMismatch = () => {
    const ref = specs()?.inheritRef;
    const viewXmlId = sidebar.xpath.inheritRefOfCurrent();
    return ref && viewXmlId && ref !== viewXmlId ? { ref, viewXmlId } : null;
  };

  return (
    <Switch>
      <Match when={xmlError()}>
        {(error) => (
          <Note tone="error" class="mx-4 mt-3">
            {xmlErrorMessage(error())}
          </Note>
        )}
      </Match>
      <Match when={!sidebar.xpath.input().trim()}>
        <p class="m-0 px-4 pt-3 text-xs text-ink-3">{t("technical_list.xpath.empty_hint")}</p>
      </Match>
      <Match when={specs()?.specs.length === 0}>
        <Note tone="warning" class="mx-4 mt-3">
          {t("technical_list.xpath.no_spec")}
        </Note>
      </Match>
      <Match when={true}>
        <Show when={inheritMismatch()}>
          {(mismatch) => (
            <Note tone="warning" class="mx-4 mt-3">
              {t("technical_list.xpath.inherit_mismatch", [mismatch().ref, mismatch().viewXmlId])}
            </Note>
          )}
        </Show>
        <Index each={sidebar.xpath.results()}>
          {(result) => (
            <SpecResultSection
              result={result()}
              loaded={props.loaded}
              collapsible={!isBareExpression(sidebar.xpath.input())}
              expandedByDefault={sidebar.xpath.results().length === 1}
              onShowInArch={props.onShowInArch}
            />
          )}
        </Index>
      </Match>
    </Switch>
  );
};

export const XPathPanel = () => {
  const sidebar = useSidebar();
  const [archOpen, setArchOpen] = createSignal(false);
  const [archFocus, setArchFocus] = createSignal<Element | null>(null);
  const allMatches = createMemo(() =>
    sidebar.xpath.results().flatMap((result) => result.trace.matches.filter(isElement)),
  );

  const isTemplateUnknown = () => sidebar.xpath.templates.surface() !== null;

  const showArch = (focus: Element | null) => {
    setArchFocus(focus);
    setArchOpen(true);
  };

  return (
    <Switch>
      <Match when={!sidebar.xpath.current()}>
        <div class="px-4 py-3">
          <StateMessage
            icon={<HugeiconsIcon icon={SourceCodeIcon} size={20} {...iconProps} />}
            title={t(
              isTemplateUnknown()
                ? "technical_list.xpath.unknown_template"
                : "technical_list.xpath.no_view",
            )}
            description={t(
              isTemplateUnknown()
                ? "technical_list.xpath.unknown_template_hint"
                : "technical_list.xpath.no_view_hint",
            )}
          />
        </div>
      </Match>
      <Match when={!sidebar.xpath.isRequested()}>
        <div class="px-4 py-3">
          <StateMessage
            icon={<HugeiconsIcon icon={SourceCodeIcon} size={20} {...iconProps} />}
            title={
              <span class="inline-block first-letter:uppercase">
                {t("technical_list.xpath.view_label", [sidebar.xpath.current()!.viewType])}
              </span>
            }
            description={t("technical_list.xpath.load_hint", [sidebar.xpath.current()!.model])}
            action={
              <Button
                color="primary"
                size="sm"
                class="text-xs"
                onClick={() => sidebar.xpath.load()}
              >
                {t("technical_list.xpath.load")}
              </Button>
            }
          />
        </div>
      </Match>
      <Match when={sidebar.xpath.loadError()}>
        <div class="px-4 py-3">
          <StateMessage
            tone="error"
            icon={<HugeiconsIcon icon={Alert02Icon} size={20} {...iconProps} />}
            title={t("technical_list.xpath.load_error")}
            description={errorMessage(sidebar.xpath.loadError(), "")}
            action={
              <Button
                color="primary"
                size="sm"
                class="text-xs"
                onClick={() => sidebar.xpath.reload()}
              >
                {t("technical_list.states.retry")}
              </Button>
            }
          />
        </div>
      </Match>
      <Match when={sidebar.xpath.loaded()}>
        {(loaded) => (
          <>
            <div class="border-b border-solid border-line bg-surface-2 px-4 py-3">
              <ViewHeader loaded={loaded()} onShowArch={() => showArch(null)} />
              <XPathInput loaded={loaded()} />
              <Show when={!loaded().combined}>
                <Note tone="warning" class="mt-2">
                  {t("technical_list.xpath.processed_arch")}
                </Note>
              </Show>
            </div>
            <div class="pb-3">
              <XPathResults loaded={loaded()} onShowInArch={showArch} />
            </div>
            <ArchViewerModal
              open={archOpen()}
              onClose={() => setArchOpen(false)}
              loaded={loaded()}
              matches={allMatches()}
              focus={archFocus()}
            />
          </>
        )}
      </Match>
      <Match when={true}>
        <div class="px-4 py-3">
          <SkeletonRows rows={4} />
        </div>
      </Match>
    </Switch>
  );
};
