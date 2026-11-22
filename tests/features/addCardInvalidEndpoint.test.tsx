import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { GoldlistDatabase } from "@/data/db";
import { AddCardDialog } from "@/features/add-card/AddCardDialog";
import { ServicesProvider } from "@/services/ServicesContext";
import { makeServices, makeTranslation } from "../helpers";

vi.mock("@/app/SettingsContext", () => ({
  useSettings: () => ({
    settings: {
      id: "app",
      nativeLanguage: "ru",
      targetLanguage: "en",
      cutoffTime: "00:00",
      freezeDays: 14,
      theme: "light",
      exampleSelectionMode: "auto",
      translationEngine: "libre",
      translationModelId: "translategemma-4b-q4f16-webgpu",
      libreTranslateUrl: "not-a-valid-endpoint",
      onboardingCompleted: true,
    },
    updateSettings: vi.fn(),
    setTheme: vi.fn(),
  }),
}));

let database: GoldlistDatabase;

afterEach(async () => {
  await database?.delete();
});

describe("AddCardDialog with an unusable remote endpoint", () => {
  it("explains the endpoint issue, links to Settings, and stays manual without a request", async () => {
    const translation = makeTranslation();
    const translate = vi.spyOn(translation, "translate");
    const getPreparationInfo = vi.spyOn(translation, "getPreparationInfo");
    const services = makeServices({
      database: (database = makeServices().database),
      translation,
      examples: async () => [{ text: "A curious cat.", source: "tatoeba" }],
    });

    render(
      <MemoryRouter initialEntries={["/today"]}>
        <ServicesProvider services={services}>
          <AddCardDialog open onClose={() => {}} />
        </ServicesProvider>
      </MemoryRouter>,
    );

    await userEvent.type(
      await screen.findByLabelText("English word or phrase"),
      "curious",
    );
    await userEvent.click(screen.getByRole("button", { name: "Translate" }));

    expect(
      await screen.findByText(/LibreTranslate needs a valid endpoint/),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open Settings → Translation" }),
    ).toHaveAttribute("href", "/settings#translation-heading");
    expect(
      screen
        .getByRole("group", { name: "Translation mode for this card" })
        .querySelector('[aria-pressed="true"]'),
    ).toHaveTextContent("Manual");
    expect(translate).not.toHaveBeenCalled();
    expect(getPreparationInfo).not.toHaveBeenCalled();

    const field = await screen.findByLabelText("Russian translation");
    await userEvent.type(field, "любопытный");
    await userEvent.click(screen.getByRole("button", { name: "Save card" }));

    await waitFor(async () =>
      expect(
        await database.cards.where("wordKey").equals("curious").first(),
      ).toBeDefined(),
    );
  });
});
