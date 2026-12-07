import { copyText, resolveAppUrl, useApiClient } from '@nocobase/app-client';
import { useCan } from '@nocobase/app-plugin-authorization/client';
import { useTranslation } from '@nocobase/i18n/client';
import { Check, Copy, Plug, RefreshCw, ShieldAlert } from 'lucide-react';
import { useMemo, useState, type ReactElement } from 'react';

import { FeedbackForm } from '#components/feedback-form';
import { PageContainer } from '#components/page-container';
import { PageHeader } from '#components/page-header';
import { Alert, AlertDescription } from '#components/ui/alert';
import { Badge } from '#components/ui/badge';
import { Button } from '#components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '#components/ui/card';
import { Input } from '#components/ui/input';
import { Label } from '#components/ui/label';
import { Skeleton } from '#components/ui/skeleton';
import { Switch } from '#components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '#components/ui/tabs';
import { Textarea } from '#components/ui/textarea';

import { useSettingsData, useSettingsLeave } from './hooks.js';

interface McpConfiguration {
  readonly enabled: boolean;
  readonly readOnly: boolean;
  readonly allowCreate: boolean;
  readonly allowUpdate: boolean;
  readonly allowDelete: boolean;
  readonly allowApiCall: boolean;
  readonly maxPageSize: number;
  readonly allowedCollections: readonly string[];
  readonly blockedCollections: readonly string[];
  readonly apiAllowlist: readonly string[];
  readonly apiDenylist: readonly string[];
  readonly updatedAt: string | null;
}

interface McpToolItem {
  readonly name: string;
  readonly source: 'builtin' | 'extension';
  readonly description: string;
  readonly readOnly: boolean;
}

interface FormDraft {
  readonly enabled: boolean;
  readonly readOnly: boolean;
  readonly allowCreate: boolean;
  readonly allowUpdate: boolean;
  readonly allowDelete: boolean;
  readonly allowApiCall: boolean;
  readonly maxPageSize: string;
  readonly allowedCollectionsText: string;
  readonly blockedCollectionsText: string;
  readonly apiAllowlistText: string;
  readonly apiDenylistText: string;
}

function toDraft(config: McpConfiguration): FormDraft {
  return {
    enabled: config.enabled,
    readOnly: config.readOnly,
    allowCreate: config.allowCreate,
    allowUpdate: config.allowUpdate,
    allowDelete: config.allowDelete,
    allowApiCall: config.allowApiCall,
    maxPageSize: String(config.maxPageSize),
    allowedCollectionsText: config.allowedCollections.join('\n'),
    blockedCollectionsText: config.blockedCollections.join('\n'),
    apiAllowlistText: config.apiAllowlist.join('\n'),
    apiDenylistText: config.apiDenylist.join('\n'),
  };
}

function parseLines(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function draftsEqual(a: FormDraft | null, b: FormDraft | null): boolean {
  if (!a || !b) return false;
  return (
    a.enabled === b.enabled &&
    a.readOnly === b.readOnly &&
    a.allowCreate === b.allowCreate &&
    a.allowUpdate === b.allowUpdate &&
    a.allowDelete === b.allowDelete &&
    a.allowApiCall === b.allowApiCall &&
    a.maxPageSize === b.maxPageSize &&
    a.allowedCollectionsText === b.allowedCollectionsText &&
    a.blockedCollectionsText === b.blockedCollectionsText &&
    a.apiAllowlistText === b.apiAllowlistText &&
    a.apiDenylistText === b.apiDenylistText
  );
}

export default function McpServerSettingsPage(): ReactElement {
  const { t } = useTranslation();
  const api = useApiClient();
  const canConfigure = useCan({
    resource: { type: 'settings', id: 'mcpServer.configuration' },
    action: 'configure',
  }).can;

  const configQuery = useSettingsData<{ data: McpConfiguration }>(
    '/mcpServer/configuration',
  );
  const toolsQuery = useSettingsData<{ data: McpToolItem[] }>(
    '/mcpServer/tools',
  );

  const savedDraft = useMemo(
    () => (configQuery.data ? toDraft(configQuery.data.data) : null),
    [configQuery.data],
  );
  const [editedDraft, setEditedDraft] = useState<FormDraft | null>(null);
  const draft = editedDraft ?? savedDraft;
  const tools = toolsQuery.data?.data ?? [];

  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<unknown>(null);
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedKind, setCopiedKind] = useState<'http' | 'stdio' | null>(null);

  const dirty = Boolean(
    canConfigure && draft && savedDraft && !draftsEqual(draft, savedDraft),
  );
  const leave = useSettingsLeave(dirty, saving, () => setEditedDraft(null));

  const mcpHttpUrl = useMemo(() => {
    const apiPath = resolveAppUrl('/api/mcp');
    if (typeof window === 'undefined') return apiPath;
    if (apiPath.startsWith('http://') || apiPath.startsWith('https://')) {
      return apiPath;
    }
    return `${window.location.origin}${apiPath}`;
  }, []);

  const openMausBotHttpSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            nocoedu: {
              type: 'http',
              url: mcpHttpUrl,
              headers: {
                'x-api-key': 'YOUR_NOCOBASE_API_KEY',
              },
            },
          },
        },
        null,
        2,
      ),
    [mcpHttpUrl],
  );

  const openMausBotStdioSnippet = useMemo(
    () =>
      JSON.stringify(
        {
          mcpServers: {
            nocoedu: {
              command: 'node',
              args: [
                '/absolute/path/to/packages/mcp-nocobase3-stdio/dist/src/index.js',
              ],
              env: {
                NOCOBASE_URL: mcpHttpUrl,
                NOCOBASE_API_KEY: 'YOUR_NOCOBASE_API_KEY',
              },
            },
          },
        },
        null,
        2,
      ),
    [mcpHttpUrl],
  );

  const handleCopy = async (kind: 'http' | 'stdio', text: string) => {
    await copyText(text);
    setCopiedKind(kind);
    window.setTimeout(() => setCopiedKind(null), 2000);
  };

  const handleReload = () => {
    setEditedDraft(null);
    setSaveError(null);
    configQuery.reload();
    toolsQuery.reload();
  };

  const handleSave = async () => {
    if (!draft || !canConfigure) return;
    setSaving(true);
    setSavedNotice(false);
    setSaveError(null);
    const parsedPageSize = Number.parseInt(draft.maxPageSize, 10);
    try {
      await api.request<{ data: McpConfiguration }>({
        path: '/mcpServer/configuration',
        method: 'PUT',
        json: {
          enabled: draft.enabled,
          readOnly: draft.readOnly,
          allowCreate: draft.allowCreate,
          allowUpdate: draft.allowUpdate,
          allowDelete: draft.allowDelete,
          allowApiCall: draft.allowApiCall,
          maxPageSize: Number.isFinite(parsedPageSize)
            ? Math.min(100, Math.max(1, parsedPageSize))
            : 50,
          allowedCollections: parseLines(draft.allowedCollectionsText),
          blockedCollections: parseLines(draft.blockedCollectionsText),
          apiAllowlist: parseLines(draft.apiAllowlistText),
          apiDenylist: parseLines(draft.apiDenylistText),
        },
      });
      setEditedDraft(null);
      configQuery.reload();
      setSavedNotice(true);
    } catch (err) {
      setSaveError(err);
    } finally {
      setSaving(false);
    }
  };

  const loading = configQuery.loading || toolsQuery.loading;
  const activeError = saveError ?? configQuery.error ?? toolsQuery.error;

  return (
    <PageContainer className='space-y-6'>
      <PageHeader
        title={t('edu.mcpServer.pageTitle')}
        description={t('edu.mcpServer.pageSubtitle')}
        actions={
          <Button
            type='button'
            variant='outline'
            size='sm'
            onClick={handleReload}
            disabled={loading}
          >
            <RefreshCw className='mr-2 size-4' />
            {t('edu.common.retry')}
          </Button>
        }
      />

      {!canConfigure && !loading && (
        <Alert>
          <ShieldAlert className='size-4' />
          <AlertDescription>
            {t('edu.mcpServer.readOnlyNotice')}
          </AlertDescription>
        </Alert>
      )}

      {savedNotice && (
        <Alert>
          <Check className='size-4' />
          <AlertDescription>{t('edu.mcpServer.saved')}</AlertDescription>
        </Alert>
      )}

      <div className='grid gap-6 lg:grid-cols-2'>
        <Card>
          <CardHeader>
            <CardTitle>{t('edu.mcpServer.policyCardTitle')}</CardTitle>
            <CardDescription>
              {t('edu.mcpServer.policyCardDescription')}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading || !draft ? (
              <div className='space-y-3'>
                <Skeleton className='h-8 w-full' />
                <Skeleton className='h-8 w-full' />
                <Skeleton className='h-24 w-full' />
              </div>
            ) : (
              <FeedbackForm
                onSubmit={handleSave}
                submitting={saving}
                error={activeError}
                values={() => draft}
                savedValues={savedDraft}
                className='space-y-4'
              >
                {leave.dialog}
                <div className='flex items-center justify-between gap-4 rounded-md border p-3'>
                  <Label htmlFor='mcp-enabled' className='cursor-pointer'>
                    {t('edu.mcpServer.enabled')}
                  </Label>
                  <Switch
                    id='mcp-enabled'
                    checked={draft.enabled}
                    disabled={!canConfigure}
                    onCheckedChange={(checked) =>
                      setEditedDraft({ ...draft, enabled: checked })
                    }
                  />
                </div>

                <div className='flex items-center justify-between gap-4 rounded-md border p-3'>
                  <Label htmlFor='mcp-readonly' className='cursor-pointer'>
                    {t('edu.mcpServer.readOnly')}
                  </Label>
                  <Switch
                    id='mcp-readonly'
                    checked={draft.readOnly}
                    disabled={!canConfigure}
                    onCheckedChange={(checked) =>
                      setEditedDraft({ ...draft, readOnly: checked })
                    }
                  />
                </div>

                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='flex items-center justify-between gap-2 rounded-md border p-3'>
                    <Label
                      htmlFor='mcp-create'
                      className='cursor-pointer text-sm'
                    >
                      {t('edu.mcpServer.allowCreate')}
                    </Label>
                    <Switch
                      id='mcp-create'
                      checked={draft.allowCreate}
                      disabled={!canConfigure || draft.readOnly}
                      onCheckedChange={(checked) =>
                        setEditedDraft({ ...draft, allowCreate: checked })
                      }
                    />
                  </div>
                  <div className='flex items-center justify-between gap-2 rounded-md border p-3'>
                    <Label
                      htmlFor='mcp-update'
                      className='cursor-pointer text-sm'
                    >
                      {t('edu.mcpServer.allowUpdate')}
                    </Label>
                    <Switch
                      id='mcp-update'
                      checked={draft.allowUpdate}
                      disabled={!canConfigure || draft.readOnly}
                      onCheckedChange={(checked) =>
                        setEditedDraft({ ...draft, allowUpdate: checked })
                      }
                    />
                  </div>
                  <div className='flex items-center justify-between gap-2 rounded-md border p-3'>
                    <Label
                      htmlFor='mcp-delete'
                      className='cursor-pointer text-sm'
                    >
                      {t('edu.mcpServer.allowDelete')}
                    </Label>
                    <Switch
                      id='mcp-delete'
                      checked={draft.allowDelete}
                      disabled={!canConfigure || draft.readOnly}
                      onCheckedChange={(checked) =>
                        setEditedDraft({ ...draft, allowDelete: checked })
                      }
                    />
                  </div>
                  <div className='flex items-center justify-between gap-2 rounded-md border p-3'>
                    <Label
                      htmlFor='mcp-api-call'
                      className='cursor-pointer text-sm'
                    >
                      {t('edu.mcpServer.allowApiCall')}
                    </Label>
                    <Switch
                      id='mcp-api-call'
                      checked={draft.allowApiCall}
                      disabled={!canConfigure}
                      onCheckedChange={(checked) =>
                        setEditedDraft({ ...draft, allowApiCall: checked })
                      }
                    />
                  </div>
                </div>

                <div className='space-y-1.5'>
                  <Label htmlFor='mcp-max-page-size'>
                    {t('edu.mcpServer.maxPageSize')}
                  </Label>
                  <Input
                    id='mcp-max-page-size'
                    type='number'
                    min={1}
                    max={100}
                    disabled={!canConfigure}
                    value={draft.maxPageSize}
                    onChange={(e) =>
                      setEditedDraft({ ...draft, maxPageSize: e.target.value })
                    }
                  />
                </div>

                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='mcp-allowed-cols'>
                      {t('edu.mcpServer.allowedCollections')}
                    </Label>
                    <Textarea
                      id='mcp-allowed-cols'
                      rows={3}
                      disabled={!canConfigure}
                      value={draft.allowedCollectionsText}
                      onChange={(e) =>
                        setEditedDraft({
                          ...draft,
                          allowedCollectionsText: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='mcp-blocked-cols'>
                      {t('edu.mcpServer.blockedCollections')}
                    </Label>
                    <Textarea
                      id='mcp-blocked-cols'
                      rows={3}
                      disabled={!canConfigure}
                      value={draft.blockedCollectionsText}
                      onChange={(e) =>
                        setEditedDraft({
                          ...draft,
                          blockedCollectionsText: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                <div className='grid gap-3 sm:grid-cols-2'>
                  <div className='space-y-1.5'>
                    <Label htmlFor='mcp-api-allow'>
                      {t('edu.mcpServer.apiAllowlist')}
                    </Label>
                    <Textarea
                      id='mcp-api-allow'
                      rows={3}
                      disabled={!canConfigure}
                      value={draft.apiAllowlistText}
                      onChange={(e) =>
                        setEditedDraft({
                          ...draft,
                          apiAllowlistText: e.target.value,
                        })
                      }
                    />
                  </div>
                  <div className='space-y-1.5'>
                    <Label htmlFor='mcp-api-deny'>
                      {t('edu.mcpServer.apiDenylist')}
                    </Label>
                    <Textarea
                      id='mcp-api-deny'
                      rows={3}
                      disabled={!canConfigure}
                      value={draft.apiDenylistText}
                      onChange={(e) =>
                        setEditedDraft({
                          ...draft,
                          apiDenylistText: e.target.value,
                        })
                      }
                    />
                  </div>
                </div>

                {canConfigure && (
                  <div className='flex flex-wrap items-center gap-2 pt-2'>
                    <Button type='submit' disabled={saving || !dirty}>
                      {saving
                        ? t('edu.mcpServer.saving')
                        : t('edu.mcpServer.save')}
                    </Button>
                    <Button
                      type='button'
                      variant='outline'
                      disabled={saving || !dirty}
                      onClick={() => setEditedDraft(null)}
                    >
                      {t('edu.mcpServer.reset')}
                    </Button>
                  </div>
                )}
              </FeedbackForm>
            )}
          </CardContent>
        </Card>

        <div className='space-y-6'>
          <Card>
            <CardHeader>
              <CardTitle className='flex items-center gap-2'>
                <Plug className='size-4' />
                {t('edu.mcpServer.connectTitle')}
              </CardTitle>
              <CardDescription>
                {t('edu.mcpServer.connectDescription')}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue='http'>
                <TabsList className='w-full justify-start overflow-x-auto'>
                  <TabsTrigger value='http'>
                    {t('edu.mcpServer.tabHttp')}
                  </TabsTrigger>
                  <TabsTrigger value='stdio'>
                    {t('edu.mcpServer.tabStdio')}
                  </TabsTrigger>
                </TabsList>
                <TabsContent value='http' className='space-y-3 pt-3'>
                  <pre className='overflow-x-auto rounded-md bg-muted p-3 text-xs'>
                    <code>{openMausBotHttpSnippet}</code>
                  </pre>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() =>
                      void handleCopy('http', openMausBotHttpSnippet)
                    }
                  >
                    {copiedKind === 'http' ? (
                      <Check className='mr-2 size-4' />
                    ) : (
                      <Copy className='mr-2 size-4' />
                    )}
                    {copiedKind === 'http'
                      ? t('edu.mcpServer.copied')
                      : t('edu.mcpServer.copy')}
                  </Button>
                </TabsContent>
                <TabsContent value='stdio' className='space-y-3 pt-3'>
                  <pre className='overflow-x-auto rounded-md bg-muted p-3 text-xs'>
                    <code>{openMausBotStdioSnippet}</code>
                  </pre>
                  <Button
                    type='button'
                    variant='outline'
                    size='sm'
                    onClick={() =>
                      void handleCopy('stdio', openMausBotStdioSnippet)
                    }
                  >
                    {copiedKind === 'stdio' ? (
                      <Check className='mr-2 size-4' />
                    ) : (
                      <Copy className='mr-2 size-4' />
                    )}
                    {copiedKind === 'stdio'
                      ? t('edu.mcpServer.copied')
                      : t('edu.mcpServer.copy')}
                  </Button>
                </TabsContent>
              </Tabs>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {t('edu.mcpServer.toolsTitle', { count: tools.length })}
              </CardTitle>
            </CardHeader>
            <CardContent className='space-y-2'>
              {tools.map((tool) => (
                <div
                  key={tool.name}
                  className='flex flex-col gap-1 rounded-md border p-3'
                >
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <code className='text-sm font-semibold'>{tool.name}</code>
                    <div className='flex items-center gap-1.5'>
                      <Badge variant={tool.readOnly ? 'secondary' : 'outline'}>
                        {tool.readOnly
                          ? t('edu.mcpServer.badgeReadOnly')
                          : t('edu.mcpServer.badgeWrite')}
                      </Badge>
                      <Badge variant='outline'>
                        {tool.source === 'builtin'
                          ? t('edu.mcpServer.badgeBuiltin')
                          : t('edu.mcpServer.badgeExtension')}
                      </Badge>
                    </div>
                  </div>
                  <p className='text-xs text-muted-foreground'>
                    {tool.description}
                  </p>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      </div>
    </PageContainer>
  );
}
