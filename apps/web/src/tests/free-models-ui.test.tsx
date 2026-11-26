import React from 'react';
import ReactDOMServer from 'react-dom/server';
import { describe, expect, it } from 'vitest';

describe('Free models only web UI states', () => {
  it('hides switch for local providers (Ollama & localhost URLs)', async () => {
    const mod = await import('../components/settings/sections/admin/ConnectionsSettingsSection');
    const FreeModelsToggleRow = (
      mod as unknown as { FreeModelsToggleRow?: React.FC<Record<string, unknown>> }
    ).FreeModelsToggleRow;
    expect(FreeModelsToggleRow).toBeDefined();
    const ToggleRow = FreeModelsToggleRow!;

    const ollamaHtml = ReactDOMServer.renderToStaticMarkup(
      <ToggleRow
        connType="ollama"
        baseUrl="https://remote-ollama.example.com"
        checked={false}
        onChange={() => {}}
        pricingSupported={null}
      />
    );
    expect(ollamaHtml).toBe('');

    const localOpenAiHtml = ReactDOMServer.renderToStaticMarkup(
      <ToggleRow
        connType="openai_compatible"
        baseUrl="http://127.0.0.1:8080/v1"
        checked={false}
        onChange={() => {}}
        pricingSupported={null}
      />
    );
    expect(localOpenAiHtml).toBe('');
  });

  it('disables switch with exact helper text when provider has no pricing metadata', async () => {
    const mod = await import('../components/settings/sections/admin/ConnectionsSettingsSection');
    const FreeModelsToggleRow = (
      mod as unknown as { FreeModelsToggleRow?: React.FC<Record<string, unknown>> }
    ).FreeModelsToggleRow;
    expect(FreeModelsToggleRow).toBeDefined();
    const ToggleRow = FreeModelsToggleRow!;

    const html = ReactDOMServer.renderToStaticMarkup(
      <ToggleRow
        connType="openai_compatible"
        baseUrl="https://api.openai.com/v1"
        checked={false}
        onChange={() => {}}
        pricingSupported={false}
      />
    );
    expect(html).toContain('Import free models only');
    expect(html).toContain('disabled');
    expect(html).toContain(
      "This provider doesn&#x27;t publish pricing in its model list, so free models can&#x27;t be detected."
    );
  });

  it('enables switch for supported remote providers and formats X of Y / zero-free messages', async () => {
    const mod = await import('../components/settings/sections/admin/ConnectionsSettingsSection');
    const FreeModelsToggleRow = (
      mod as unknown as { FreeModelsToggleRow?: React.FC<Record<string, unknown>> }
    ).FreeModelsToggleRow;
    const formatFreeDiscoveryMessage = (
      mod as unknown as {
        formatFreeDiscoveryMessage?: (opts: {
          pricingSupported: boolean | null | undefined;
          freeModelsOnly: boolean;
          freeCount: number;
          totalCount: number;
        }) => string | null;
      }
    ).formatFreeDiscoveryMessage;

    expect(FreeModelsToggleRow).toBeDefined();
    expect(formatFreeDiscoveryMessage).toBeDefined();
    const ToggleRow = FreeModelsToggleRow!;

    const enabledHtml = ReactDOMServer.renderToStaticMarkup(
      <ToggleRow
        connType="openai_compatible"
        baseUrl="https://openrouter.ai/api/v1"
        checked={true}
        onChange={() => {}}
        pricingSupported={true}
      />
    );
    expect(enabledHtml).toContain('Import free models only');
    expect(enabledHtml).toContain('aria-checked="true"');
    expect(enabledHtml).not.toContain('disabled=""');

    expect(
      formatFreeDiscoveryMessage!({
        pricingSupported: true,
        freeModelsOnly: true,
        freeCount: 3,
        totalCount: 10,
      })
    ).toContain('3 of 10 models are free');

    expect(
      formatFreeDiscoveryMessage!({
        pricingSupported: true,
        freeModelsOnly: true,
        freeCount: 0,
        totalCount: 5,
      })
    ).toContain('No free models found for this provider');
  });

  it('renders a Free badge in ModelPickerList and unavailability banner in ChatPage when active model is removed', async () => {
    const pickerMod = await import('../components/chat/ModelPicker');
    const ModelPickerList = (
      pickerMod as unknown as { ModelPickerList?: React.FC<Record<string, unknown>> }
    ).ModelPickerList;
    expect(ModelPickerList).toBeDefined();
    const PickerList = ModelPickerList!;

    const pickerHtml = ReactDOMServer.renderToStaticMarkup(
      <PickerList
        models={[
          {
            id: 'vendor/free-alpha',
            name: 'Free Alpha',
            connectionId: 'c1',
            connectionName: 'OpenRouter',
            connectionType: 'openai_compatible',
            isLocal: false,
            isFree: true,
          },
          {
            id: 'vendor/paid-beta',
            name: 'Paid Beta',
            connectionId: 'c1',
            connectionName: 'OpenRouter',
            connectionType: 'openai_compatible',
            isLocal: false,
            isFree: false,
          },
        ]}
        selectedModel={null}
        activeIndex={0}
        onHoverIndex={() => {}}
        onSelect={() => {}}
      />
    );
    expect(pickerHtml).toContain('Free Alpha');
    expect(pickerHtml).toContain('>Free<');

    const { isChatModelUnavailable, ChatModelUnavailableNotice } = await import('../pages/ChatPage');
    const availableModels = [
      {
        id: 'vendor/free-alpha',
        name: 'Free Alpha',
        connectionId: 'c1',
        connectionName: 'OpenRouter',
        connectionType: 'openai_compatible' as const,
        isLocal: false,
        isFree: true,
      },
    ];

    expect(
      isChatModelUnavailable(
        { connectionId: 'c1', modelId: 'vendor/paid-beta' },
        availableModels,
        false
      )
    ).toBe(true);
    expect(
      isChatModelUnavailable(
        { connectionId: 'c1', modelId: 'vendor/free-alpha' },
        availableModels,
        false
      )
    ).toBe(false);

    const noticeHtml = ReactDOMServer.renderToStaticMarkup(
      <ChatModelUnavailableNotice modelId="vendor/paid-beta" />
    );
    expect(noticeHtml).toContain('no longer available for new messages');
    expect(noticeHtml).toContain('vendor/paid-beta');
  });
});
