import { useEffect, useRef } from 'react';

/**
 * Custom hook that sets up an interval and cleans it up on unmount.
 * @param {Function} callback - The function to execute on each interval.
 * @param {number} delay - The delay in milliseconds between each execution.
 */
export default function useInterval(callback, delay) {
  const savedCallback = useRef();

  // Remember the latest callback.
  useEffect(() => {
    savedCallback.current = callback;
  }, [callback]);

  // Set up the interval.
  useEffect(() => {
    function tick() {
      savedCallback.current();
    }
    if (delay !== null) {
      let id = setInterval(tick, delay);
      return () => clearInterval(id);
    }
  }, [delay]);
}
