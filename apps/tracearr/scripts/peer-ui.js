// Called unconditionally by Tracearr's SessionContent, with its own React instance.
function useSiloPeer(React, session, staff) {
  const [value, setValue] = React.useState(null);
  const ip = session.ipAddress;
  const id =
    staff &&
    session.server?.type === 'silo' &&
    !session.stoppedAt &&
    session.state !== 'stopped' &&
    /^(100\.(?:6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.|fd7a:115c:a1e0:)/i.test(ip)
      ? session.id
      : null;

  React.useEffect(() => {
    setValue(null);
    if (!id) return;
    let timer;
    const controller = new AbortController();
    const refresh = async () => {
      let data = null;
      try {
        const response = await fetch(
          new URL('api/v1/sessions/' + encodeURIComponent(id), document.baseURI),
          {
            headers: { 'X-Silo-Peer': '1' },
            cache: 'no-store',
            signal: controller.signal,
          },
        );
        if (response.status === 200) data = await response.json();
      } catch {
        // Do not keep a stale direct address when the session disappears.
      }
      if (controller.signal.aborted) return;
      setValue(data?.overlay === ip ? { ...data, id } : null);
      timer = setTimeout(refresh, 15000);
    };
    refresh();
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [id, ip]);

  if (!id || value?.id !== id || value.overlay !== ip) return null;
  const h = React.createElement;
  const row = (label, text, mono) =>
    h(
      'div',
      { className: 'flex items-center justify-between gap-2 text-sm' },
      h('span', { className: 'text-muted-foreground' }, label),
      h(
        'span',
        {
          className: mono ? 'font-mono text-xs' : '',
          style: { overflowWrap: 'anywhere', textAlign: 'right' },
        },
        text,
      ),
    );
  const path =
    value.path === 'direct'
      ? 'Direct'
      : value.path === 'peer-relay'
        ? 'Peer relay'
        : value.path === 'derp'
          ? 'DERP relay' + (value.region ? ' · ' + value.region.toUpperCase() : '')
          : 'Unknown';
  return h(
    React.Fragment,
    null,
    row('Client IP', value.client || 'Unavailable', !!value.client),
    row('Connection', path),
  );
}
