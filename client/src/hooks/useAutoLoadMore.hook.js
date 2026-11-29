import { useEffect, useState } from "react";

export const MAX_AUTO_PAGES = 5;

// The pills hide every ad loaded so far: matching ads may be further down the list, so load more
// pages by itself, up to MAX_AUTO_PAGES per filter. After that the page offers a "load more" button.
// `filterKey` changes with the filter: a new filter gets its own MAX_AUTO_PAGES.
export function useAutoLoadMore({ active, empty, hasNextPage, isFetchingNextPage, fetchNextPage, filterKey }) {
  const [counted, setCounted] = useState({ key: filterKey, pages: 0 });
  const pages = counted.key === filterKey ? counted.pages : 0;
  const wanted = active && empty && hasNextPage;

  useEffect(() => {
    if (!wanted || isFetchingNextPage || pages >= MAX_AUTO_PAGES) return;
    fetchNextPage().then(() =>
      setCounted((c) => ({ key: filterKey, pages: (c.key === filterKey ? c.pages : 0) + 1 }))
    );
  }, [wanted, isFetchingNextPage, pages, fetchNextPage, filterKey]);

  return {
    searching: wanted && pages < MAX_AUTO_PAGES, // still loading pages by itself
    gaveUp: wanted && pages >= MAX_AUTO_PAGES, // nothing in the pages it loaded; more exist
  };
}
