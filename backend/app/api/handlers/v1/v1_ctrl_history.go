package v1

import (
	"net/http"

	"github.com/google/uuid"
	"github.com/hay-kot/httpkit/errchain"
	"github.com/sysadminsmedia/homebox/backend/internal/core/services"
	"github.com/sysadminsmedia/homebox/backend/internal/data/repo"
	"github.com/sysadminsmedia/homebox/backend/internal/web/adapters"
)

// HandleHistoryGet godoc
//
//	@Summary		Get History
//	@Description	Who changed what, newest first.
//	@Tags			History
//	@Produce		json
//	@Param			page		query		int			false	"page number"
//	@Param			pageSize	query		int			false	"entries per page, at most 500"
//	@Param			entityId	query		string		false	"only this entity"
//	@Param			userId		query		string		false	"only changes by this user"
//	@Param			kind		query		[]string	false	"only these kinds"	collectionFormat(multi)	Enums(created, deleted, stock, moved, updated, imported, wiped)
//	@Param			includeUndo	query		bool		false	"also the changes made by undoing others"
//	@Success		200			{object}	repo.PaginationResult[repo.EntityEvent]
//	@Router			/v1/history [GET]
//	@Security		Bearer
func (ctrl *V1Controller) HandleHistoryGet() errchain.HandlerFunc {
	fn := func(r *http.Request, query repo.EntityEventQuery) (repo.PaginationResult[repo.EntityEvent], error) {
		auth := services.NewContext(r.Context())
		return ctrl.repo.Entities.GetHistory(auth, auth.GID, query)
	}

	return adapters.Query(fn, http.StatusOK)
}

// HandleHistoryUndo godoc
//
//	@Summary		Undo Change
//	@Description	Fails with 409 if the value was changed again since. Of the stock only the
//	@Description	difference is taken back, so later changes to it stay.
//	@Tags			History
//	@Produce		json
//	@Param			id	path		string	true	"Entry ID"
//	@Success		200	{object}	repo.EntityEvent
//	@Failure		409	{object}	validate.ErrorResponse
//	@Router			/v1/history/{id}/undo [POST]
//	@Security		Bearer
func (ctrl *V1Controller) HandleHistoryUndo() errchain.HandlerFunc {
	fn := func(r *http.Request, ID uuid.UUID) (repo.EntityEvent, error) {
		auth := services.NewContext(r.Context())
		return ctrl.repo.Entities.UndoEvent(auth, auth.GID, ID)
	}

	return adapters.CommandID("id", fn, http.StatusOK)
}
