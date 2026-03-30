"use client";

import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from "react";
import SectionErrorFallback from "./SectionErrorFallback";

type ErrorBoundaryProps = {
  body?: string;
  children: ReactNode;
  fallback?: ReactNode;
  fallbackClassName?: string;
  resetKey?: unknown;
  sectionName: string;
  title?: string;
};

type ErrorBoundaryState = {
  hasError: boolean;
};

export default class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = {
    hasError: false,
  };

  static getDerivedStateFromError() {
    return {
      hasError: true,
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error(`[ui-boundary] ${this.props.sectionName}`, {
      componentStack: errorInfo.componentStack,
      message: error.message,
      stack: error.stack,
    });
  }

  componentDidUpdate(prevProps: ErrorBoundaryProps) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        this.props.fallback || (
          <SectionErrorFallback
            title={this.props.title}
            body={this.props.body}
            className={this.props.fallbackClassName}
          />
        )
      );
    }

    return this.props.children;
  }
}
