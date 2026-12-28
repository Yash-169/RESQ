import React, { useEffect, useImperativeHandle, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMap } from '@vis.gl/react-google-maps';
import type { LatLngPoint } from '../types/dispatch';
import { isValidLatLng } from '../utils/routeGeometry';

export interface HtmlMapMarkerHandle {
  setPosition: (pos: LatLngPoint) => void;
}

interface HtmlMapMarkerProps {
  position: LatLngPoint;
  zIndex?: number;
  children: React.ReactNode;
}

export const HtmlMapMarker = React.forwardRef<
  HtmlMapMarkerHandle,
  HtmlMapMarkerProps
>(({ position, zIndex = 10, children }, ref) => {
  const map = useMap();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const overlayRef = React.useRef<{
    overlay: google.maps.OverlayView;
    drawPosition: () => void;
  } | null>(null);

  const posRef = React.useRef(position);
  if (isValidLatLng(position)) {
    posRef.current = position;
  }
  const zIndexRef = React.useRef(zIndex);
  zIndexRef.current = zIndex;

  useImperativeHandle(
    ref,
    () => ({
      setPosition: (nextPos: LatLngPoint) => {
        if (!isValidLatLng(nextPos)) return;
        posRef.current = nextPos;
        overlayRef.current?.drawPosition();
      },
    }),
    []
  );

  useEffect(() => {
    if (!map) return;

    const div = document.createElement('div');
    div.style.position = 'absolute';
    div.style.left = '0px';
    div.style.top = '0px';
    div.style.transform = 'translate(-50%, -50%)';
    div.style.willChange = 'left, top';
    div.style.zIndex = String(zIndexRef.current);

    class PortalOverlay extends google.maps.OverlayView {
      onAdd() {
        google.maps.OverlayView.preventMapHitsFrom(div);
        const panes = this.getPanes();
        panes?.overlayMouseTarget.appendChild(div);
        setContainer(div);
      }

      draw() {
        const projection = this.getProjection();
        if (!projection || !isValidLatLng(posRef.current)) return;
        const px = projection.fromLatLngToDivPixel(
          new google.maps.LatLng(posRef.current.lat, posRef.current.lng)
        );
        if (px && Number.isFinite(px.x) && Number.isFinite(px.y)) {
          div.style.left = `${px.x}px`;
          div.style.top = `${px.y}px`;
        }
        div.style.zIndex = String(zIndexRef.current);
      }

      onRemove() {
        if (div.parentNode) {
          div.parentNode.removeChild(div);
        }
        setContainer(null);
      }
    }

    const overlay = new PortalOverlay();
    overlay.setMap(map);

    overlayRef.current = {
      overlay,
      drawPosition: () => {
        overlay.draw();
      },
    };

    return () => {
      overlayRef.current = null;
      overlay.setMap(null);
    };
  }, [map]);

  useEffect(() => {
    if (isValidLatLng(position)) {
      posRef.current = position;
    }
    overlayRef.current?.drawPosition();
  }, [position.lat, position.lng, zIndex]);

  if (!container) return null;
  return createPortal(children, container);
});

HtmlMapMarker.displayName = 'HtmlMapMarker';
