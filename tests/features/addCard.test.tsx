import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getInteractionCount } from "@/app/interactionLock";
import { AddCardDialog } from "@/features/add-card/AddCardDialog";
import { createCard } from "@/data/cardRepository";
import type { GoldlistDatabase } from "@/data/db";
import type { ExampleDraft, ExampleSelectionMode } from "@/domain/types";
import type { AppServices } from "@/services/ServicesContext";
import type {
  TranslationService,
  TranslationStatus,
} from "@/services/translation/types";
import { getSettings, updateSettings } from "@/data/settingsRepository";
import { loadAttemptsFor, TRANSLATION_MODELS } from "@/services/translation/models";
import { makeServices, makeTranslation, renderProviders } from "../helpers";

let database: GoldlistDatabase;

beforeEach(() => {
  database = makeServices().database;
});

afterEach(async () => {
  await database.delete();
});

async function renderDialog({
  onClose = vi.fn(),
  translation,
  examples,
  exampleSelectionMode = "auto",
}: {
  onClose?: () => void;
  translation?: TranslationService;
  examples?: AppServices["examples"];
  exampleSelectionMode?: ExampleSelectionMode;
} = {}) {
  const services = makeServices({ database, translation, examples });
  render(
    renderProviders({
      services,
      children: (
        <AddCardDialog
          open
          onClose={onClose}
          exampleSelectionMode={exampleSelectionMode}
        />
      ),
    }),
  );
  await screen.findByLabelText("English word or phrase");
  return { onClose };
}

function makeControllableTranslation(initial: TranslationStatus) {
  let status = initial;
  const listeners = new Set<(next: TranslationStatus) => void>();
  let resolveTranslation: ((translation: string) => void) | undefined;
  const service: TranslationService = {
    translate: vi.fn(
      () =>
        new Promise<string>((resolve) => {
          resolveTranslation = resolve;
        }),
    ),
    getStatus: () => status,
    subscribeStatus(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    dispose() {
      listeners.clear();
    },
  };
  return {
    service,
    setStatus(next: TranslationStatus) {
      status = next;
      for (const listener of listeners) {
        listener(next);
      }
    },
    resolve(translation = "любопытный") {
      resolveTranslation?.(translation);
    },
  };
}

describe("AddCardDialog", () => {
  it("holds the update interaction lock while the dialog is open", async () => {
    const services = makeServices({ database });
    const view = render(
      renderProviders({
        services,
        children: <AddCardDialog open={false} onClose={() => {}} />,
      }),
    );
    expect(getInteractionCount()).toBe(0);

    view.rerender(
      renderProviders({
        services,
        children: <AddCardDialog open onClose={() => {}} />,
      }),
    );
    await waitFor(() => expect(getInteractionCount()).toBe(1));

    view.rerender(
      renderProviders({
        services,
        children: <AddCardDialog open={false} onClose={() => {}} />,
      }),
    );
    await waitFor(() => expect(getInteractionCount()).toBe(0));
  });

  it("translates, shows examples, and saves a card", async () => {
    const { onClose } = await renderDialog();
    await userEvent.type(
      screen.getByLabelText("English word or phrase"),
      "curious",
    );
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    const translation = await screen.findByLabelText("Russian translation");
    await waitFor(() => expect(translation).toHaveValue("curious (перевод)"));

    expect(await screen.findByText("An example sentence with curious.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    expect(card).toBeDefined();
    expect(card?.status).toBe("copper");
    expect(await database.examples.where("cardId").equals(card!.id).count()).toBe(1);
  });

  it("skips translation in manual mode and requires a typed translation", async () => {
    const translation = makeTranslation();
    const translate = vi.spyOn(translation, "translate");
    const prepare = vi.spyOn(translation, "prepare");
    const getPreparationInfo = vi.spyOn(translation, "getPreparationInfo");
    await updateSettings(database, { translationEngine: "manual" });
    const { onClose } = await renderDialog({
      translation,
      examples: async () => [{ text: "A curious cat.", source: "tatoeba" }],
    });

    await userEvent.type(
      screen.getByLabelText("English word or phrase"),
      "curious",
    );
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    const field = await screen.findByLabelText("Russian translation");
    expect(field).toHaveValue("");
    expect(await screen.findByText("A curious cat.")).toBeInTheDocument();
    expect(
      screen.getByText(/Manual translation is on/),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "Save card" }));
    expect(
      await screen.findByText(
        "Enter the Russian translation before saving this card.",
      ),
    ).toBeInTheDocument();
    expect(await database.cards.count()).toBe(0);

    await userEvent.type(field, "любопытный");
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    expect(card?.translation).toBe("любопытный");
    expect(await database.examples.where("cardId").equals(card!.id).count()).toBe(1);
    expect(translate).not.toHaveBeenCalled();
    expect(prepare).not.toHaveBeenCalled();
    expect(getPreparationInfo).not.toHaveBeenCalled();
  });

  it("keeps manual example selection available in manual translation mode", async () => {
    const candidates: ExampleDraft[] = [
      { text: "A curious cat.", source: "tatoeba" },
      { text: "A curious dog.", source: "tatoeba" },
    ];
    await updateSettings(database, { translationEngine: "manual" });
    const { onClose } = await renderDialog({
      exampleSelectionMode: "manual",
      examples: async () => candidates,
    });

    await userEvent.type(
      screen.getByLabelText("English word or phrase"),
      "curious",
    );
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    const field = await screen.findByLabelText("Russian translation");
    expect(field).toHaveValue("");
    await userEvent.click(
      await screen.findByRole("button", { name: "A curious dog." }),
    );
    await userEvent.type(field, "любопытный");
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    expect(card?.translation).toBe("любопытный");
    expect(await database.examples.where("cardId").equals(card!.id).toArray()).toHaveLength(1);
  });

  it("lets manual selection store only chosen candidates", async () => {
    const candidates: ExampleDraft[] = [
      { text: "A curious cat.", source: "tatoeba" },
      { text: "A curious dog.", source: "tatoeba" },
      { text: "A curious bird.", source: "tatoeba" },
    ];
    const { onClose } = await renderDialog({
      exampleSelectionMode: "manual",
      examples: async () => candidates,
    });

    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    expect(
      await screen.findByText(/Choose your own examples for better control/),
    ).toBeInTheDocument();

    await userEvent.click(screen.getByRole("button", { name: "A curious cat." }));
    await userEvent.click(screen.getByRole("button", { name: "A curious bird." }));
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    const stored = await database.examples.where("cardId").equals(card!.id).toArray();
    expect(stored.map((example) => example.text).sort()).toEqual([
      "A curious bird.",
      "A curious cat.",
    ]);
  });

  it("allows manual selection to save without examples and caps at three", async () => {
    const candidates: ExampleDraft[] = [
      { text: "A curious cat.", source: "tatoeba" },
      { text: "A curious dog.", source: "tatoeba" },
      { text: "A curious bird.", source: "tatoeba" },
      { text: "A curious fish.", source: "tatoeba" },
    ];
    const { onClose } = await renderDialog({
      exampleSelectionMode: "manual",
      examples: async () => candidates,
    });

    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    await screen.findByText(/Choose your own examples for better control/);

    for (const candidate of candidates) {
      await userEvent.click(screen.getByRole("button", { name: candidate.text }));
    }
    expect(screen.getByRole("alert")).toHaveTextContent("up to three");

    await userEvent.click(screen.getByRole("button", { name: "Save card" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    expect(await database.examples.where("cardId").equals(card!.id).count()).toBe(3);
  });

  it("allows saving a manual card with no Tatoeba examples", async () => {
    const { onClose } = await renderDialog({
      exampleSelectionMode: "manual",
      examples: async () => [],
    });

    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    await screen.findByText(/No Tatoeba candidates/);
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    expect(await database.examples.where("cardId").equals(card!.id).count()).toBe(0);
  });

  it("adds a custom example during card creation", async () => {
    const { onClose } = await renderDialog({ examples: async () => [] });
    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    await screen.findByLabelText("Russian translation");

    await userEvent.type(
      screen.getByLabelText("Add your own example"),
      "  My own sentence.  ",
    );
    await userEvent.click(screen.getByRole("button", { name: "Add example" }));
    expect(await screen.findByText("My own sentence.")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const card = await database.cards.where("wordKey").equals("curious").first();
    const stored = await database.examples.where("cardId").equals(card!.id).toArray();
    expect(stored).toEqual([
      expect.objectContaining({ text: "My own sentence.", source: "user" }),
    ]);
  });

  it("blocks a duplicate word", async () => {
    await createCard(database, {
      word: "curious",
      translation: "любопытный",
      examples: [],
    });
    await renderDialog();

    await userEvent.type(screen.getByLabelText("English word or phrase"), "  CURIOUS ");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("you already knew that");
    expect(await database.cards.count()).toBe(1);
  });

  it("shows one shared status bar with the percentage above the bar", async () => {
    const controllable = makeControllableTranslation({ phase: "queued" });
    await renderDialog({ translation: controllable.service });

    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    act(() => {
      controllable.setStatus({ phase: "downloading", progress: 42 });
    });

    const status = await screen.findByRole("status");
    expect(status).toHaveTextContent("Downloading the translation model");
    expect(screen.getAllByRole("status")).toHaveLength(1);
    const percent = screen.getByText("42%");
    const bar = screen.getByRole("progressbar");
    expect(bar).toHaveAttribute("aria-valuenow", "42");
    expect(
      percent.compareDocumentPosition(bar) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("keeps one status bar while the WebGPU fallback initializes", async () => {
    const controllable = makeControllableTranslation({ phase: "queued" });
    await renderDialog({ translation: controllable.service });

    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    act(() => {
      controllable.setStatus({ phase: "downloading", progress: 80 });
      controllable.setStatus({
        phase: "initializing",
        progress: 80,
        message: "WebGPU is unavailable. Falling back to WebAssembly.",
      });
    });

    expect(await screen.findByText("80%")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "WebGPU is unavailable. Falling back to WebAssembly.",
    );
    expect(screen.getAllByRole("status")).toHaveLength(1);
    expect(screen.getAllByRole("progressbar")).toHaveLength(1);

    act(() => {
      controllable.setStatus({ phase: "downloading", progress: 85 });
    });
    expect(await screen.findByText("85%")).toBeInTheDocument();
    expect(screen.getAllByRole("status")).toHaveLength(1);
  });

  it("falls back to a manual translation when automatic translation fails", async () => {
    const status: TranslationStatus = { phase: "queued" };
    const translation: TranslationService = {
      translate: vi.fn(async () => {
        throw new Error("model missing");
      }),
      getStatus: () => status,
      subscribeStatus: () => () => {},
      dispose() {},
    };
    const { onClose } = await renderDialog({ translation });

    await userEvent.type(screen.getByLabelText("English word or phrase"), "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(
      await screen.findByText(/Automatic translation failed/),
    ).toBeInTheDocument();

    const input = screen.getByLabelText("Russian translation");
    await userEvent.type(input, "любопытный");
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect((await database.cards.where("wordKey").equals("curious").first())?.translation).toBe(
      "любопытный",
    );
  });

  it("asks before downloading an uncached model and keeps the word on cancel", async () => {
    const base = makeTranslation();
    const model = TRANSLATION_MODELS[0]!;
    const translation: TranslationService = {
      ...base,
      getPreparationInfo: async () => ({
        model,
        compatibility: {
          model,
          compatible: true,
          attempts: loadAttemptsFor(model),
        },
        cache: {
          supported: true,
          cached: false,
          unknown: false,
          sizeBytes: model.sizeBytes,
        },
        needsDownload: true,
      }),
      prepare: vi.fn(async () => undefined),
    };
    await renderDialog({ translation });

    const input = screen.getByLabelText("English word or phrase");
    await userEvent.type(input, "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(
      await screen.findByRole("alertdialog", {
        name: "Download translation model?",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText(/2\.6 GB/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Not now" }));

    expect(input).toHaveValue("curious");
    expect(await database.cards.count()).toBe(0);
  });

  it("downloads the model after consent and translates", async () => {
    const base = makeTranslation();
    const model = TRANSLATION_MODELS[0]!;
    const prepare = vi.fn(async () => undefined);
    const translation: TranslationService = {
      ...base,
      getPreparationInfo: async () => ({
        model,
        compatibility: {
          model,
          compatible: true,
          attempts: loadAttemptsFor(model),
        },
        cache: {
          supported: true,
          cached: false,
          unknown: false,
          sizeBytes: model.sizeBytes,
        },
        needsDownload: true,
      }),
      prepare,
    };
    await renderDialog({ translation });

    await userEvent.type(
      screen.getByLabelText("English word or phrase"),
      "curious",
    );
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Download model" }),
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Russian translation")).toHaveValue(
        "curious (перевод)",
      ),
    );
    expect(prepare).toHaveBeenCalledWith({ modelId: model.id, consent: true });
  });

  it("cancels a model download without losing the word", async () => {
    const base = makeTranslation();
    const model = TRANSLATION_MODELS[0]!;
    const cancelPreparation = vi.fn();
    const translation: TranslationService = {
      ...base,
      getPreparationInfo: async () => ({
        model,
        compatibility: {
          model,
          compatible: true,
          attempts: loadAttemptsFor(model),
        },
        cache: {
          supported: true,
          cached: false,
          unknown: false,
          sizeBytes: model.sizeBytes,
        },
        needsDownload: true,
      }),
      prepare: () => new Promise<void>(() => undefined),
      cancelPreparation,
    };
    await renderDialog({ translation });

    const input = screen.getByLabelText("English word or phrase");
    await userEvent.type(input, "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Download model" }),
    );
    await userEvent.click(
      screen.getByRole("button", { name: "Cancel download" }),
    );

    expect(cancelPreparation).toHaveBeenCalled();
    expect(input).toHaveValue("curious");
    expect(screen.getByText(/Download cancelled/)).toBeInTheDocument();
  });

  it("switches to LibreTranslate from the consent prompt", async () => {
    const base = makeTranslation();
    const model = TRANSLATION_MODELS[0]!;
    const translation: TranslationService = {
      ...base,
      getPreparationInfo: async () => ({
        model,
        compatibility: {
          model,
          compatible: true,
          attempts: loadAttemptsFor(model),
        },
        cache: {
          supported: true,
          cached: false,
          unknown: false,
          sizeBytes: model.sizeBytes,
        },
        needsDownload: true,
      }),
      prepare: vi.fn(async () => undefined),
    };
    await renderDialog({ translation });

    await userEvent.type(
      screen.getByLabelText("English word or phrase"),
      "curious",
    );
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    await userEvent.click(
      await screen.findByRole("button", { name: "Use LibreTranslate" }),
    );

    await waitFor(() =>
      expect(screen.getByLabelText("Russian translation")).toHaveValue(
        "curious (перевод)",
      ),
    );
    expect((await getSettings(database)).translationEngine).toBe("libre");
  });

  it("retries a failed translation without losing the word", async () => {
    const translate = vi
      .fn<TranslationService["translate"]>()
      .mockRejectedValueOnce(new Error("model unavailable"))
      .mockResolvedValueOnce("любопытный");
    const translation: TranslationService = {
      ...makeTranslation(),
      translate,
    };
    await renderDialog({ translation });

    const input = screen.getByLabelText("English word or phrase");
    await userEvent.type(input, "curious");
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    expect(await screen.findByText(/model unavailable/)).toBeInTheDocument();
    expect(input).toHaveValue("curious");

    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() =>
      expect(screen.getByLabelText("Russian translation")).toHaveValue(
        "любопытный",
      ),
    );
    expect(translate).toHaveBeenCalledTimes(2);
  });

  it("requires a word", async () => {
    await renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Enter an English word or phrase.",
    );
  });

  it("closes on cancel", async () => {
    const { onClose } = await renderDialog();
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalled();
  });
});
