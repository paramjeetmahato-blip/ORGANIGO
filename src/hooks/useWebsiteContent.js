import { useEffect, useState } from "react";
import {
  getPublishedWebsiteContent
} from "../services/websiteContentApi";

export default function useWebsiteContent(slug) {
  const [state, setState] = useState({
    slug: null,
    content: null,
    loading: true,
    error: null
  });

  if (state.slug !== slug) {
    setState({
      slug,
      content: null,
      loading: true,
      error: null
    });
  }

  useEffect(() => {
    const controller = new AbortController();



    getPublishedWebsiteContent(
      slug,
      controller.signal
    )
      .then(content => {
        if (!controller.signal.aborted) {
          setState({
            slug,
            content,
            loading: false,
            error: null
          });
        }
      })
      .catch(error => {
        if (!controller.signal.aborted) {
          setState({
            slug,
            content: null,
            loading: false,
            error: error.message
          });
        }
      });

    return () => controller.abort();

  }, [slug]);

  if (state.slug !== slug) {
    return {
      content: null,
      loading: true,
      error: null
    };
  }

  return state;
}
